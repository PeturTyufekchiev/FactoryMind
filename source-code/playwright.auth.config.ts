import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/auth",
  outputDir: "test-results/auth",
  use: { baseURL: process.env.FM_AUTH_BASE_URL || "http://127.0.0.1:5173" },
  reporter: "list",
});
