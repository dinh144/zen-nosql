import { defineConfig } from "vitest/config";

process.env.MONGODB_DB = "goc_unit";

export default defineConfig({
  test: {
    globalSetup: "./tests/setup-database.ts",
  },
});
