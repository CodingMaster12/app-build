import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { one, q, tx } from "./db";
import { UserError } from "./errors";

export type User = { id: string; email: string; name: string };
export const SESSION_DAYS = 30;
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(24).toString("base64url");

const N = 32768,
  R = 8,
  P = 1;
const derive = (pw: string, salt: Buffer, n = N) =>
  new Promise<Buffer>((res, rej) =>
    scrypt(pw.normalize("NFKC"), salt, 32, { N: n, r: R, p: P, maxmem: 128 * n * R * 2 }, (e, k) => (e ? rej(e) : res(k))),
  );
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${N}$${salt.toString("base64")}$${(await derive(pw, salt)).toString("base64")}`;
}
async function verify(pw: string, stored: string) {
  const [, n, salt, key] = stored.split("$");
  const want = Buffer.from(key!, "base64");
  return timingSafeEqual(want, await derive(pw, Buffer.from(salt!, "base64"), Number(n)));
}
let dummy: Promise<string> | undefined;

/** Counts one attempt and refuses once the limit is passed. Works across server instances. */
export async function rateLimit(key: string, max: number, minutes: number) {
  const r = await one<{ hits: number }>(
    `insert into rate_limits(key, window_start, hits) values ($1, now(), 1)
     on conflict (key) do update set hits = case when rate_limits.window_start < now() - make_interval(mins => $2) then 1 else rate_limits.hits + 1 end,
       window_start = case when rate_limits.window_start < now() - make_interval(mins => $2) then now() else rate_limits.window_start end returning hits`,
    [sha(key), minutes],
  );
  if (r!.hits > max) throw new UserError(`Too many tries. Wait ${minutes} minutes and try again.`);
}

const email = z.string().trim().toLowerCase().pipe(z.email("Enter an email address like name@example.com.").max(254));
const password = z.string().min(10, "Use a password of at least 10 characters.").max(200, "Use a password under 200 characters.");
const check = <T>(s: z.ZodType<T>, v: unknown): T => {
  const r = s.safeParse(v);
  if (!r.success) throw new UserError(r.error.issues[0]!.message);
  return r.data;
};
const newRecovery = () => randomBytes(10).toString("hex").toUpperCase().match(/.{5}/g)!.join("-");
const cleanCode = (c: string) => c.toUpperCase().replace(/[^0-9A-F]/g, "");

export async function signUp(input: { email: string; name: string; password: string; adult: boolean }, ip = "local") {
  await rateLimit(`signup:${ip}`, 20, 60);
  const e = check(email, input.email),
    pw = check(password, input.password),
    name = check(z.string().trim().min(1, "Enter your name.").max(80), input.name);
  if (!input.adult) throw new UserError("You must be 18 or older to keep a team's books here.");
  const code = newRecovery();
  const u = await one<User>(
    "insert into users(email, name, pw_hash, recovery_hash) values ($1,$2,$3,$4) on conflict (email) do nothing returning id, email, name",
    [e, name, await hashPassword(pw), sha(cleanCode(code))],
  );
  if (!u) throw new UserError("That email already has an account. Log in, or use your recovery code.");
  return { user: u, recoveryCode: code, token: await startSession(u.id) };
}

export async function logIn(input: { email: string; password: string }, ip = "local") {
  const e = input.email.trim().toLowerCase();
  await rateLimit(`login-ip:${ip}`, 50, 15);
  await rateLimit(`login:${e}`, 10, 15);
  const u = await one<User & { pw_hash: string }>("select id, email, name, pw_hash from users where email = $1", [e]);
  const good = await verify(input.password.slice(0, 200), u?.pw_hash ?? (await (dummy ??= hashPassword("x")))); // same work either way
  if (!u || !good) throw new UserError("That email and password do not match.");
  return { user: { id: u.id, email: u.email, name: u.name }, token: await startSession(u.id) };
}

export async function recover(input: { email: string; code: string; password: string }, ip = "local") {
  const e = input.email.trim().toLowerCase();
  await rateLimit(`recover-ip:${ip}`, 20, 60);
  await rateLimit(`recover:${e}`, 5, 60);
  const pw = check(password, input.password),
    next = newRecovery(),
    hash = await hashPassword(pw);
  const u = await one<User>(
    "update users set pw_hash = $3, recovery_hash = $4 where email = $1 and recovery_hash = $2 returning id, email, name",
    [e, sha(cleanCode(input.code)), hash, sha(cleanCode(next))],
  );
  if (!u) throw new UserError("That email and recovery code do not match.");
  await q("delete from sessions where user_id = $1", [u.id]);
  return { user: u, recoveryCode: next, token: await startSession(u.id) };
}

async function startSession(userId: string) {
  const t = newToken();
  await q("delete from sessions where expires_at < now()");
  await q("delete from rate_limits where window_start < now() - interval '1 day'");
  await q("insert into sessions(token_hash, user_id, expires_at) values ($1,$2, now() + make_interval(days => $3))", [
    sha(t),
    userId,
    SESSION_DAYS,
  ]);
  return t;
}
export const userForToken = (t: string) =>
  one<User>(
    "select u.id, u.email, u.name from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()",
    [sha(t)],
  );
export const endSession = (t: string) => q("delete from sessions where token_hash = $1", [sha(t)]);

export async function deleteAccount(userId: string, pw: string) {
  await rateLimit(`delete:${userId}`, 10, 15);
  const u = await one<{ pw_hash: string }>("select pw_hash from users where id = $1", [userId]);
  if (!u || !(await verify(pw.slice(0, 200), u.pw_hash))) throw new UserError("That password is not right. Nothing was deleted.");
  await tx(async (t) => {
    // Teams with another treasurer stay. A signer alone cannot run a team, so those teams go too.
    await t.query(
      "delete from teams where id in (select team_id from members where user_id = $1 and role = 'treasurer') and id not in (select team_id from members where user_id <> $1 and role = 'treasurer')",
      [userId],
    );
    await t.query("delete from users where id = $1", [userId]);
  });
}
