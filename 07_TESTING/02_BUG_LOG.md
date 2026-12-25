# Bug log

| # | Found by | Problem | Fix | Status |
|---|---|---|---|---|
| 1 | Integration test | Bank rows with the same date lost their order from the file | Added a sequence column and sorted by it | FIXED, tested |
| 2 | Integration test | The sample season showed all 17 families as behind | Moved the first due date; now 2 are behind | FIXED, tested |
| 3 | Looking at screenshots | Budget page said "You have changes families have not seen" when nothing had changed. A real team could hit it by removing a line and adding it back | Comparison ignores order; lines have a sequence column | FIXED, tested |
| 4 | Screenshots | A bank row linked to an existing entry still asked for a "name parents will see" | Field is hidden for that choice | FIXED, checked by eye |
| 5 | Screenshots | The e-Transfer address broke mid-word on phones | Address has its own line | FIXED |
| 6 | Screenshots | On phones the current tab could sit off-screen, and bank controls were narrow | Tab scrolls into view; controls use the full width | FIXED |
| 7 | Print check | Table rows split across printed pages | Rows stay whole; tighter print spacing | FIXED |
| 8 | Print check | The site promised a "one-page report" but the sample prints on two | Changed the wording | FIXED |
| 9 | Review | On a serverless host with no database set, records would have gone to a temporary disk and vanished | The app refuses to start there without `DATABASE_URL` | FIXED, not exercised on a real host |
| 10 | Browser tests | 5 failures, all from the test acting before the page had changed | Tests wait for the new page. No app code changed for this | FIXED |

## Known limits, not fixed
- A treasurer who loses both password and recovery code cannot get back in. There is no email reset.
- Receipts are stored in the database, so they will use up free storage first.
- A new season cannot yet be copied from the last one.
- Handing over needs the outgoing treasurer to take part.
