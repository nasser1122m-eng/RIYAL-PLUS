import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  outputDir: "../../.cache/card-compare-browser",
  timeout: 30_000,
  retries: 0,
  use: {
    ...devices["iPhone 13"],
    browserName: "chromium",
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:80",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : undefined,
  },
});