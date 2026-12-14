import { defineConfig } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { fixtureBrowserProxy, fixtureMongoUri } from "./e2e/fixture-network.mjs";

process.env.MONGODB_DB = "goc_e2e";
process.env.ZEN_TEST_DB = "goc_e2e";
const database = { MONGODB_DB: "goc_e2e", ZEN_TEST_DB: "goc_e2e" };

const fixtureMode = process.env.ZEN_E2E_FIXTURE_HAIKU === "1";
if (fixtureMode) process.env.MONGODB_URI = fixtureMongoUri(process.env.MONGODB_URI);
const forwarded = process.env.STRIPE_FORWARD === "1";
const stripe = fixtureMode || process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_");
const local = "http://127.0.0.1:4417";
const hosted = "http://127.0.0.1:4419";
const fixture: Record<string, string> = fixtureMode
  ? { NEXT_TELEMETRY_DISABLED: "1", NODE_OPTIONS: [process.env.NODE_OPTIONS, "--import=" + pathToFileURL(resolve("e2e/haiku-fixture.mjs")).href].filter(Boolean).join(" ") }
  : {};

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/assert-test-database.ts",
  workers: 1,
  use: { baseURL: local, ...(fixtureMode && { launchOptions: { proxy: fixtureBrowserProxy }, serviceWorkers: "block" }) },
  webServer: [
    {
      command: "node --env-file=.env tests/setup-database.ts && pnpm start -H 127.0.0.1 -p 4417",
      timeout: 180_000,
      url: local,
      env: { ...database, ...fixture, STRIPE_SECRET_KEY: "", APP_URL: local },
    },
    ...(stripe ? [{
      command: "pnpm start -H 127.0.0.1 -p 4419",
      url: hosted,
      env: {
        ...database,
        ...fixture,
        STRIPE_SECRET_KEY: fixtureMode ? "sk_test_fixture" : process.env.STRIPE_SECRET_KEY!,
        STRIPE_WEBHOOK_SECRET: !fixtureMode && forwarded ? (process.env.STRIPE_WEBHOOK_SECRET ?? "") : "whsec_zen_playwright_local_fixture",
        APP_URL: hosted,
      },
    }] : []),
  ],
});
