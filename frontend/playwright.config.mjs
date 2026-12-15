import { chromium, defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

const channel = process.env.PLAYWRIGHT_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : "chrome");

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/preview.mjs",
  workers: 1,
  forbidOnly: true,
  reporter: "list",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  use: {
    browserName: "chromium",
    channel,
    viewport: { width: 1536, height: 864 },
    locale: "zh-CN",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
