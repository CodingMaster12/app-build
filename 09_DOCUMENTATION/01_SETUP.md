# Run Dueline on your computer

You need Node.js 20.9 or newer. No account, key or database install is needed.

```
cd 06_APPLICATION
npm install
npm run dev
```

Open http://localhost:3000, create an account, save the recovery code, then choose **Open the sample season**. On the Bank page, download the practice file and import it.

Records are kept in `06_APPLICATION/.data`. Stop the app before copying that folder. Deleting it erases your local records.

| Command | Does |
|---|---|
| `npm run check` | Lint, types, 86 tests and a production build |
| `npm run e2e -- --trace off` | Browser tests. Run `npm run build` first, and `npx playwright install chromium` once |
| `npm run build && npm start` | Production version, locally |

To use another PostgreSQL server, copy `.env.example` to `.env.local` and set `DATABASE_URL`.
