import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./capture",
  workers: 1,
  timeout: 120_000,
  outputDir: "./.work/test-results",
  use: { trace: "off", screenshot: "off", video: "off" },
});
