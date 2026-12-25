# PRD: Dueline v1

**Problem.** A volunteer treasurer must collect dues by e-Transfer, prove spending to parents, and file reconciled statements, using a spreadsheet nobody else can check.

**Users.** Treasurer (primary, adult volunteer, a few evenings a month, often on a phone). Second signer. Parent (30 seconds, by link). Association treasurer (oversight).

**Success measures (targets are HYPOTHESIS).** Budget posted within 20 minutes of sign-up; 80% of e-Transfer rows matched correctly on first confirm; one reconciled month per active team; 1 in 3 pilots pays.

## P0: must work to ship
| ID | Requirement | Acceptance |
|---|---|---|
| P0-1 | Account: sign up (18+), log in, log out, recovery code | Wrong password and unknown email look identical; recovery code works once |
| P0-2 | Team season with opening balance | Member-only access |
| P0-3 | Families by label, with aliases and optional fee override | Notice against children's names |
| P0-4 | Budget lines; fee = shortfall ÷ families, rounded up to a whole dollar | Never collects less than the budget |
| P0-5 | Publish numbered budget versions; families vote by link; over 10% change flagged | Old votes stay with old version |
| P0-6 | Instalments that add up to the fee exactly | No lost cents |
| P0-7 | Ledger with payments, expenses, voids, and "a family paid this" credit | Voids keep history |
| P0-8 | Parent page: budget vs actual, balance, spending, group progress | No other family identifiable |
| P0-9 | Family link: own balance, next due, vote | Revocable |
| P0-10 | Bank CSV import with duplicate protection and match suggestions | Never posts without confirmation; says when unsure |
| P0-11 | Monthly reconciliation and printable statement | Shows difference and outstanding items |
| P0-12 | Export and delete | CSV download; deletion removes data |

## P1
Receipts; second-signer approval; association dashboard; season close with surplus split; plan gates and test checkout; fee calculator; sample season; activity log.

## P2
Real Stripe checkout; email reminders; French; new season copied from the last; treasurer hand-over without the old treasurer.

## P3
Offline app; other currencies; bank feeds; receipt text recognition.

## Behavioural design, and its limits
- **Social proof** with a true count, never names.
- **Smaller, dated steps** instead of one lump sum.
- **Precommitment:** families vote on a budget before paying.
- **Friction where it protects:** voids need a reason; large expenses need a second person.
- **Not used:** shame lists, countdowns, streaks, false urgency, hidden renewal.
