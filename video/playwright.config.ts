import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

export default defineConfig({
  testDir: "./capture",
  workers: 1,
  timeout: 120_000,
  outputDir: resolve(process.env.VIDEO_WORK_DIR ?? "video/.work", "test-results"),
  use: { trace: "off", screenshot: "off", video: "off" },
});
