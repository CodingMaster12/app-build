import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { SESSION_DAYS, userForToken } from "./auth";
import { getBook } from "./book";
import { NotFound } from "./errors";

const secure = () => process.env.NODE_ENV === "production" && !(process.env.APP_URL ?? "").startsWith("http://");
const NAME = "dueline_session";
export async function setSession(token: string) {
  (await cookies()).set(NAME, token, { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: SESSION_DAYS * 86400 });
}
export const readSession = async () => (await cookies()).get(NAME)?.value ?? null;
export const clearSession = async () => {
  (await cookies()).delete(NAME);
};
export const currentUser = cache(async () => {
  const t = await readSession();
  return t ? userForToken(t) : null;
});
export async function requireUser(next?: string) {
  const u = await currentUser();
  if (!u) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return u;
}
export async function clientIp() {
  const h = await headers();
  return h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
/** The team's book, or a 404 for both "missing" and "not yours". */
export const pageBook = cache(async (id: string) => {
  const u = await requireUser(`/app/t/${id}`);
  try {
    return { user: u, book: await getBook(u.id, id) };
  } catch (e) {
    if (e instanceof NotFound) notFound();
    throw e;
  }
});
export async function origin() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}
