import { defineConfig, devices } from "@playwright/test";
// Runs against the production build with a throwaway in-memory database. Run `npm run build` first.
export default defineConfig({
  testDir: "tests/e2e",
  workers: 2,
  timeout: 60_000,
  reporter: "list",
  use: { baseURL: "http://localhost:3100", permissions: ["clipboard-read", "clipboard-write"] },
  webServer: {
    command: "npx next start -p 3100",
    url: "http://localhost:3100/api/health",
    reuseExistingServer: false,
    env: { DATA_DIR: "memory", APP_URL: "http://localhost:3100", DATABASE_URL: process.env.E2E_DATABASE_URL ?? "" },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
