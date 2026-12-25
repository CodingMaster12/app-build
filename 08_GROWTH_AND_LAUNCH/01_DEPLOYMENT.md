# Deployment

**Status: NEEDS AUTHORIZATION. Nothing has been deployed and no account was created.**

Target: Netlify Free for the app, Neon Free for the database. Vercel Hobby does not allow commercial use.

## Before you start
- Confirm that Neon Free allows commercial use. This was not confirmed.
- Check both providers' current limits on their own pages. The research read search extracts, not the pages.

## Steps
1. **Database.** In Neon, create a project in a Canadian region if one is offered. Otherwise pick the nearest and name the country on the privacy page. Copy the **pooled** connection string.
2. **Site.** In Netlify, import the GitHub repository. Set the base directory to `06_APPLICATION`. The rest comes from `netlify.toml`.
3. **Settings.** Add these in Netlify, never in git:

| Name | Value |
|---|---|
| `DATABASE_URL` | The Neon connection string. Mark it secret |
| `APP_URL` | The site's `https://` address |
| `BILLING_MODE` | `off` for pilots |
| `CONTACT_EMAIL` | An address you read |

4. **Deploy.** The tables are created on the first request.
5. **Check.** Open `/api/health`. Then sign up, open the sample season, import the practice file, reconcile a month, and open the parent link in a private window.

## Undo
In Netlify, publish the previous deploy. Database changes only add things so far, so older code still runs.

## What $0 means here
Both plans stop at their limits instead of billing. If the site pauses, treasurers cannot reach their books until the month resets. Each production deploy uses 15 of 300 monthly credits, so deploy in batches.
