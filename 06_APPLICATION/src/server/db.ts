import "server-only";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export interface Q {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
interface Driver extends Q {
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  exec(sql: string, q?: Q): Promise<void>;
  close(): Promise<void>;
}

const DATE_OID = 1082,
  NUMERIC = 1700,
  INT8 = 20;

async function embedded(dir: string | undefined): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) mkdirSync(path.dirname(path.resolve(dir)), { recursive: true });
  const parsers = { [DATE_OID]: (v: string) => v, [INT8]: Number, [NUMERIC]: Number };
  const pg = await PGlite.create(dir ? { dataDir: dir, parsers } : { parsers });
  return {
    query: async <T>(s: string, p?: unknown[]) => (await pg.query<T>(s, p)).rows,
    tx: (fn) =>
      pg.transaction((t) => fn({ query: async <R>(s: string, p?: unknown[]) => (await t.query<R>(s, p)).rows })) as Promise<never>,
    exec: async (s) => {
      await pg.exec(s);
    },
    close: () => pg.close(),
  };
}

async function server(url: string): Promise<Driver> {
  const pg = (await import("pg")).default;
  const types = {
    getTypeParser: (oid: number, format?: "text" | "binary") =>
      oid === DATE_OID ? (v: string) => v : oid === INT8 || oid === NUMERIC ? Number : pg.types.getTypeParser(oid, format as "text"),
  };
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    types: types as never,
  });
  pool.on("error", (e) => console.error("Idle database connection failed:", e.message));
  return {
    query: async <T>(s: string, p?: unknown[]) => (await pool.query(s, p)).rows as T[],
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const r = await fn({ query: async <R>(s: string, p?: unknown[]) => (await c.query(s, p)).rows as R[] });
        await c.query("commit");
        return r;
      } catch (e) {
        await c.query("rollback").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
    exec: async (s) => {
      await pool.query(s);
    },
    close: () => pool.end(),
  };
}

async function migrate(d: Driver, real: boolean) {
  await d.exec(
    "create table if not exists migrations (name text primary key, at timestamptz not null default now()); alter table migrations enable row level security;",
  );
  const dir = path.join(process.cwd(), "migrations");
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    const sql = readFileSync(path.join(dir, f), "utf8");
    if (real)
      await d.exec(
        `begin; select pg_advisory_xact_lock(727401); do $mig$ begin if not exists (select 1 from migrations where name = '${f}') then execute $body$${sql}$body$; insert into migrations(name) values ('${f}'); end if; end $mig$; commit;`,
      );
    else if (!(await d.query("select 1 from migrations where name = $1", [f])).length)
      await d.exec(`begin; ${sql}; insert into migrations(name) values ('${f}'); commit;`);
  }
}

const g = globalThis as unknown as { __dueline?: Promise<Driver> };
export function db(): Promise<Driver> {
  return (g.__dueline ??= (async () => {
    const url = process.env.DATABASE_URL;
    // Serverless disks are wiped between runs: refuse to start rather than lose records.
    if (!url && (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL))
      throw new Error("DATABASE_URL is required in production");
    const d = url ? await server(url) : await embedded(process.env.DATA_DIR === "memory" ? undefined : process.env.DATA_DIR || ".data");
    await migrate(d, !!url);
    return d;
  })().catch((e) => {
    g.__dueline = undefined;
    throw e;
  }));
}
export const q = async <T>(sql: string, params?: unknown[]) => (await db()).query<T>(sql, params);
export const one = async <T>(sql: string, params?: unknown[]) => (await q<T>(sql, params))[0] ?? null;
export const tx = async <T>(fn: (q: Q) => Promise<T>) => (await db()).tx(fn);
