import { defineConfig } from "@playwright/test";
import { cookiesAnswered } from "./tests/cookies-answered";
const baseURL = process.env.FM_AUTH_BASE_URL || "http://127.0.0.1:5173";
export default defineConfig({
  testDir: "tests/auth",
  outputDir: "test-results/auth",
  use: { baseURL, storageState: cookiesAnswered(baseURL) },
  reporter: "list",
});
