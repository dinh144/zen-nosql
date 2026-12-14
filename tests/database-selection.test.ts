import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";

test.each([
  { runner: { VITEST: "true" }, name: undefined },
  { runner: { TEST_WORKER_INDEX: "0" }, name: "goc" },
  { runner: { ZEN_TEST_DB: "goc_e2e" }, name: "goc_unit" },
  { runner: { ZEN_TEST_DB: "goc" }, name: "goc" },
])("database initialization rejects an unsafe test target", ({ runner, name }) => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", 'await import("./lib/db.ts")'], {
    // An invalid URI proves the selection guard runs before client construction.
    env: { NODE_ENV: "production", MONGODB_URI: "invalid", ...runner, ...(name ? { MONGODB_DB: name } : {}) },
    encoding: "utf8",
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Test database must be selected explicitly");
});
