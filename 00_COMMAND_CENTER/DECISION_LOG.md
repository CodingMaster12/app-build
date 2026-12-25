# Decision log (all 2026-12-25)

| Decision | Why | Revisit if |
|---|---|---|
| Build Dueline | Highest score, 77/100: the work is often compulsory and team money pays | Interviews show no pain |
| Never hold or move money | Avoids payment regulation and risk | Only with legal advice |
| CSV upload, not a bank feed | $0, no bank passwords | Real CSVs lack sender names |
| $39 per team, $349 per association, paid once a year | Within the range of comparable tools; lower fees than subscriptions | Pilots refuse |
| Free tier includes the parent page and export | Free rivals exist, and parents spread the word | Nobody upgrades |
| Charge for matching, approval and reconciliation | Associations ask for that proof | Same |
| No field for a child's name | Not needed | Never |
| Plain SQL on PostgreSQL, embedded locally | No account needed, and it can move hosts | |
| Own login with a recovery code, no email | $0 and no outside account | Before charging |
| Netlify and Neon, not Vercel | Vercel's free plan bars commercial use | Limits change |
| Test checkout only | Your instruction | You authorize live payments |
| Receipts in the database | Simple and free | About 65 receipt-heavy teams |
| Budget comparison ignores line order | It caused a false "changes" notice | |
| Refuse to start on serverless hosts without a database | Records would vanish | |
| Playwright kept at 1.63.0 | Matches the browser installed here | Your own computer |
