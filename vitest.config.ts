import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

process.env.MONGODB_DB = "goc_unit";
process.env.ZEN_TEST_DB = "goc_unit";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    globalSetup: "./tests/setup-database.ts",
  },
});
