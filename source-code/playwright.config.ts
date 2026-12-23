import { defineConfig, devices } from "@playwright/test";
import { cookiesAnswered } from "./tests/cookies-answered";
const baseURL = process.env.FM_BASE_URL || "http://127.0.0.1:5180";
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/reference",
  use: {
    baseURL,
    storageState: cookiesAnswered(baseURL),
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: process.env.FM_BASE_URL
    ? undefined
    : {
        command: `"${process.execPath}" node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5180 --strictPort`,
        url: "http://127.0.0.1:5180",
        env: { VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "" },
        reuseExistingServer: false,
      },
  reporter: [["list"], ["html", { open: "never" }]],
});
