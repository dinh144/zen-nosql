import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../deploy/runtime-config.py", import.meta.url));

test("runtime config keeps the optional Voyage key private and removes it when disabled", () => {
  const directory = mkdtempSync(join(tmpdir(), "zen-runtime-config-"));
  try {
    const run = (args: string[], input?: string) => spawnSync(
      "sh", ["-c", 'umask 077; exec python3 "$@"', "sh", script, ...args],
      { cwd: directory, env: { NODE_ENV: "test", PATH: process.env.PATH }, encoding: "utf8", input },
    );
    const flags = "ZEN_INLINE_EDITS=1\nZEN_TEXT_EDITS=0\nZEN_CATALOGUE_QA=1\n";
    const dotenv = [
      "ANTHROPIC_API_KEY=fixture-anthropic",
      "STRIPE_SECRET_KEY=sk_test_fixture",
      "STRIPE_WEBHOOK_SECRET=whsec_fixture",
      flags,
    ].join("\n");
    const voyage = "fixture-voyage-token";
    const uploadArgs = ["upload", "fixture-stack", "fixture.env", "adc.json"];
    const dotenvPath = join(directory, "fixture.env");
    const state = join(directory, "state");
    const search = join(state, "mongo/search");
    const flagsPath = join(state, "flags.env");
    mkdirSync(search, { recursive: true });
    mkdirSync(join(state, "app"));
    writeFileSync(join(directory, "adc.json"), JSON.stringify({ type: "authorized_user" }));

    for (const enabled of [true, false]) {
      writeFileSync(dotenvPath, enabled ? `${dotenv}VOYAGE_API_KEY=${voyage}\n` : dotenv);
      const upload = run(uploadArgs);
      expect(upload.status, upload.stderr).toBe(0);
      expect(upload.stderr).toBe("");
      const { Value: value } = JSON.parse(upload.stdout);
      const config = JSON.parse(value);
      expect(Object.hasOwn(config, "VOYAGE_API_KEY")).toBe(enabled);
      expect(config.VOYAGE_API_KEY).toBe(enabled ? voyage : undefined);

      const prepare = run(["prepare", state], value);
      expect(prepare.status, prepare.stderr).toBe(0);
      expect(prepare.stdout).toBe("");
      expect(prepare.stderr).toBe("");
      expect(readFileSync(flagsPath, "utf8")).toBe(flags);
      expect(statSync(flagsPath).mode & 0o777).toBe(0o600);
      const appJson = readFileSync(join(state, "app/app.json"), "utf8");
      const app = JSON.parse(appJson);
      expect(app.ZEN_AUTOEMBED).toBe(enabled ? "1" : "0");
      expect(Object.hasOwn(app, "VOYAGE_API_KEY")).toBe(false);
      expect(appJson.includes(voyage)).toBe(false);

      for (const filename of ["voyage-query", "voyage-index"]) {
        const path = join(search, filename);
        if (enabled) {
          expect(readFileSync(path, "utf8")).toBe(voyage);
          expect(statSync(path).mode & 0o777, filename).toBe(0o600);
        } else {
          expect(existsSync(path), filename).toBe(false);
        }
      }
    }

    for (const [key, error] of [
      ["fixture token", "VOYAGE_API_KEY must be a single token"],
      ["x".repeat(4096), "Configuration exceeds the Standard SecureString 4 KiB limit"],
    ]) {
      writeFileSync(dotenvPath, `${dotenv}VOYAGE_API_KEY=${key}\n`);
      const upload = run(uploadArgs);
      expect(upload.status).toBe(1);
      expect(upload.stdout).toBe("");
      expect(upload.stderr).toBe(`${error}\n`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
