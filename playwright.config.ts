import { defineConfig } from "@playwright/test";

// `npm run smoke`: drives the dev server in headless Chromium with the local game
// install and real saves. Not part of `npm run check` (needs Stellaris on disk).
// Runs in the installed Edge by default (the browser the app targets); set
// PW_CHANNEL=chromium to use Playwright's own build (`npx playwright install chromium`).
const PORT = 5176;

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 180_000,
  retries: 0,
  reporter: "list",
  outputDir: "e2e/.results",
  use: {
    baseURL: `http://localhost:${PORT}/`,
    channel: process.env.PW_CHANNEL ?? "msedge",
    viewport: { width: 1600, height: 1000 },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
