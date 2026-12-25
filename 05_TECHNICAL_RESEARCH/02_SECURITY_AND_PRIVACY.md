# Security and privacy

Not legal advice. Have a lawyer or legal clinic review it before charging anyone.

## Canadian privacy law
- **PIPEDA** covers personal information in commercial activity. Dueline is a commercial service, so assume it applies to Dueline even where the team or association is usually outside it. The OPC lists minor hockey associations among groups not usually covered. VERIFIED [OPC](https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/the-personal-information-protection-and-electronic-documents-act-pipeda/r_o_p/02_05_d_19/)
- **Alberta, B.C. and Quebec** have their own private-sector laws. Quebec's Law 25 adds duties such as a named privacy officer (my knowledge, not researched here). The launch copy excludes nobody but is English only; get advice before marketing in Quebec.
- **OPC Children's Privacy Code**, launched 20 Oct 2026, applies to services directed at children or likely to be accessed by them, under 18. An organisation that decides its service is not should document why. VERIFIED [OPC](https://www.priv.gc.ca/en/opc-news/news-and-announcements/2026/nr-c_261020/)
- Under 13, a parent must consent. VERIFIED [OPC](https://www.priv.gc.ca/en/privacy-topics/privacy-for-businesses/appropriate-handling-of-personal-information/collecting-personal-information-and-consent/consent/gl_omc_201805/)

### Recorded assessment: is Dueline likely to be accessed by children?
**No.** It is bookkeeping for adult treasurers; sign-up requires confirming you are 18 or over; there is no chat, feed, game or child-appealing content. Family links go to parents. Because the subject is children's sport, the design still follows the Code's direction: least data, private by default, no profiling, no ads.

## Data decisions

| Decision | Reason |
|---|---|
| Families have a label, not a child's name. The form says so. No birth date, jersey number, photo, school or address | Minors' data is not needed to track dues |
| Raw CSV is never stored. Long digit runs are masked | Avoid keeping account numbers |
| Other families' balances are never shown; only "14 of 17 are up to date" | Privacy and dignity |
| Parent links are 192-bit random, revocable, `noindex`, `no-referrer` | Links are the access control |
| No analytics, ad or third-party requests | Less to disclose |
| Export and delete in the app | Access and deletion rights |
| Association sees totals, never families | Minimum disclosure |

## Payments law
Dueline never holds, moves or initiates funds. FINTRAC's MSB test and the Retail Payment Activities Act turn on remitting or performing payment functions. No source found addresses bookkeeping software directly, so "not covered" is a **HYPOTHESIS**. Moving money later would change this. Do not add it without advice.

## Threats and controls

| Threat | Control |
|---|---|
| Reading another team's data | Every team query passes one membership check; tested |
| Password guessing | scrypt, database-backed rate limits, same message for unknown email and wrong password |
| Session theft | HttpOnly, SameSite=Lax, Secure in production; only hashes stored |
| CSRF | Next.js server-action origin check, SameSite |
| XSS | React escaping, CSP, no raw HTML |
| Malicious receipt | Type checked by file signature, size cap, served as attachment-safe with `nosniff` and sandbox CSP |
| CSV formula injection | Exported cells starting with = + - @ are neutralised |
| Dishonest treasurer | Entries are voided, never deleted; activity log; second signer; bank reconciliation. This **deters and reveals**; it cannot prevent fraud |
| Secrets in git | `.env*` ignored, template only |
