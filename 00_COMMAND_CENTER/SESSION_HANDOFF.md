# Session handoff (2026-12-25)

**Read first:** MASTER_STATUS, then NEXT_ACTIONS. Do not redo the research.

**Branch:** `claude/zealous-turing-bd1ffd`. No pull request was opened, because none was asked for.

**Done:** everything that can be done without real users, real bank files or authorization.

**Resume with**
```
cd 06_APPLICATION && npm ci && npm run check && npm run e2e -- --trace off
```
Expect 86 tests and 12 browser tests to pass.

**Open issues:** see `../07_TESTING/02_BUG_LOG.md`, "Known limits".

**Watch for**
- Local databases made before commit "Fix budget change check" lack a column. Delete `.data`.
- `next dev` writes an `AGENTS.md`; it is ignored by git.
- Next.js here is version 16: the request hook is `src/proxy.ts`, not `middleware.ts`.
- Research came from search extracts, because this environment blocks most websites. Open the key sources before relying on them, above all the free-plan terms.

**Do not, without the owner's yes:** deploy, create accounts, contact anyone, take payments, spend money.
