# Stack and free infrastructure

| Choice | Why | Rejected |
|---|---|---|
| Next.js, TypeScript, Tailwind | Server-rendered forms, one codebase, your stated preference, and it fits | Separate SPA and API: more to maintain |
| PostgreSQL through plain SQL | Portable to any host, no vendor lock-in | Firebase |
| **PGlite** (embedded Postgres) for local use and tests | Same SQL as production; `npm run dev` needs no database install or account | SQLite: different SQL |
| Own email + password auth (scrypt, hashed session tokens) with a one-time recovery code | $0, no external account, no email service needed | Hosted auth: another account and vendor for minors-adjacent data |
| No email sending | Free tiers need a verified domain; the app writes the reminder and you send it | Paid email |

## Free-tier limits

| Service | Limit found | Commercial use | Label |
|---|---|---|---|
| **Vercel Hobby** | n/a | **Not allowed for commercial use** | VERIFIED [docs](https://vercel.com/docs/plans/hobby) |
| **Netlify Free (chosen)** | 300 credits/month, hard cap, 15 per production deploy, 10 per GB-hour compute; sites pause at the cap | Allowed | VERIFIED [web apps](https://www.netlify.com/solutions/web-applications/), [pricing](https://www.netlify.com/pricing/) |
| **Neon Free (chosen)** | 1 GB per project, 100 CU-hours per project; no overage billing (Neon pages disagree on older figures) | Not checked: UNKNOWN | VERIFIED [FAQ](https://neon.com/faqs/free-plan-limits-and-quotas) |
| Supabase Free | 500 MB; **pauses after a week of low activity** | UNKNOWN | VERIFIED [docs](https://supabase.com/docs/guides/platform/free-project-pausing) |
| Cloudflare Workers Free | 100,000 requests/day, **10 ms CPU per request** | n/a | VERIFIED [limits](https://developers.cloudflare.com/workers/platform/limits). Password hashing and server rendering would likely exceed 10 ms |
| Render Free | Sleeps after 15 min; about 1 min to wake; "not intended for production" | UNKNOWN | VERIFIED [docs](https://render.com/docs/free) |

Your Neon, Supabase and Vercel accounts are connected to this session. **None was touched**; creating a project there needs your authorisation.

## Capacity (ESTIMATED)
A team season is roughly 300 ledger rows plus up to 100 receipts of about 150 KB, so about 15 MB. 1 GB holds roughly 65 receipt-heavy teams, or thousands without receipts. Receipts are the first limit reached. The next step is object storage, which will need authorisation if paid.
