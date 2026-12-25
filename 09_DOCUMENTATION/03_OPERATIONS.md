# How it is built and how to look after it

## Map

| Place | Holds |
|---|---|
| `src/lib` | Pure rules: money, dates, fees, CSV reading, matching. No database |
| `src/server/book.ts` | Every team operation, and the single access check |
| `src/server/auth.ts`, `session.ts` | Accounts and cookies |
| `src/server/db.ts` | One interface for the embedded database and PostgreSQL; runs migrations |
| `src/app` | Pages. `actions.ts` only connects forms to the server functions |
| `src/proxy.ts` | Content security policy |
| `migrations` | Tables, applied in name order |

**Rules to keep:** money is whole cents; reach team data only through `book.ts`; posted entries are voided, never edited; no inline styles, because the security policy blocks them.

## Changing the database
`001_init.sql` can be edited only until the first deployment. After that, add `002_...sql` and never change an old file. If you ran an earlier copy locally, delete `.data` to pick up the latest tables.

## Weekly, about 10 minutes once live
1. Open `/api/health`.
2. Read the host's error log.
3. Check storage and credits against the free limits.
4. Run `npm audit`.
5. Answer mail.

## Backup
Use PostgreSQL's own tool, and keep the file encrypted and off the host:
```
pg_dump "$DATABASE_URL" -Fc -f dueline.dump
```
Restore into an empty database:
```
pg_restore --no-owner -d "$NEW_DATABASE_URL" dueline.dump
```
Rehearsed on 2026-12-25 with a local PostgreSQL 16: login and the sample season worked from the restored copy. Repeat it on the real host before the first pilot.

## If something goes wrong
- **A private link leaks:** the treasurer replaces it in the app.
- **The database password leaks:** change it at the host, update the setting and redeploy.
- **Personal data is exposed:** take the site offline, write down what happened, and get advice on notifying people and the Privacy Commissioner. PIPEDA can require both.
