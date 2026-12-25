# Test report (2026-12-25)

Everything below was run in this project. Nothing is estimated.

| Check | Result |
|---|---|
| Lint and type check | Clean |
| Unit and integration tests, embedded database | **86 of 86 pass** (58 unit, 28 integration) |
| The same 86 tests on PostgreSQL 16 | **86 of 86 pass** |
| Production build | Succeeds |
| Browser tests, desktop Chrome and emulated Pixel 7, embedded database | **12 of 12 pass** (6 journeys on each) |
| Browser tests on PostgreSQL 16 | **12 of 12 pass** |
| `npm audit` | 0 known vulnerabilities |
| Records survive a server restart, both databases | Pass |
| Backup and restore on local PostgreSQL | Pass: login and records intact in the restored copy |
| Clean clone, `npm ci`, `npm run check` | Pass |
| `npm run dev`, sign-up to sample season | Works, no browser errors |
| Printed statement and parent page | Reviewed as PDF, 2 pages each for the sample |

## What the browser tests cover
1. Whole season: sign up, team, families, budget, parent vote, test checkout, bank CSV, matching, receipt, reconciliation, export.
2. Accessibility (axe) and no sideways scrolling, page by page.
3. A second signer joins and approves a large expense.
4. Recovery code, log out, wrong password.
5. A stranger gets 404 or 401 on another team's pages, guessed links fail, a forged cross-site request is refused, security headers are present, and login cannot redirect to another site.
6. The calculator, including bad input.

## Speed
200 requests per page, 10 at once, server and client on the same machine. A free host will be slower, mostly on the first request after a quiet spell.

| Page | Embedded, p50 / p95 | PostgreSQL, p50 / p95 |
|---|---|---|
| Landing | 49 / 94 ms | 48 / 109 ms |
| Overview | 107 / 121 ms | 66 / 74 ms |
| Parent page | 80 / 90 ms | 57 / 67 ms |
| Bank | 92 / 140 ms | 60 / 91 ms |

## Not tested
- **Real bank files.** The importer has only seen synthetic CSVs. This is the largest technical risk.
- Real phones, Safari and Firefox. The phone test is Chrome emulation.
- Screen readers in use. Automated checks find only some accessibility problems.
- Netlify and Neon. Nothing has been deployed.
- Real payments. There is no live payment code.
- An independent security test.
- Real users.

Screenshots of the sample season are in `screenshots/`. All names and amounts in them are invented.
