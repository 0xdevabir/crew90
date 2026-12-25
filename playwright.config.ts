import { defineConfig } from "@playwright/test";

const PORT = 3102;

/** Runs against the production build with its own database file. Stop `pnpm dev` first: both use the same port. */
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1440, height: 900 }, locale: "en-GB", timezoneId: "Europe/London" },
  webServer: {
    command: "pnpm build && pnpm start",
    port: PORT,
    timeout: 240_000,
    reuseExistingServer: false,
    env: { DATABASE_URL: "file:./data/e2e.db", APP_URL: `http://localhost:${PORT}` },
  },
});
