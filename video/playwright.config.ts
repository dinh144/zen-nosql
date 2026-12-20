import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";
import { fixtureMongoUri } from "../e2e/fixture-network.mjs";

if (process.env.ZEN_E2E_FIXTURE_HAIKU !== "1" || process.env.MONGODB_DB !== "goc_e2e" ||
    process.env.ZEN_TEST_DB !== "goc_e2e" || !process.env.BASELINE_VECTOR) throw Error("Run fixture capture via video/capture.sh");
process.env.MONGODB_URI = fixtureMongoUri(process.env.MONGODB_URI);

export default defineConfig({
  testDir: "./capture",
  workers: 1,
  timeout: 150_000,
  outputDir: resolve(process.env.VIDEO_WORK_DIR ?? "video/.work", "test-results"),
  use: { trace: "off", screenshot: "off", video: "off" },
});
