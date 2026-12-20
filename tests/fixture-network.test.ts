import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import { fixtureFetch, fixtureMongoUri } from "../e2e/fixture-network.mjs";

test.each([false, true])("the Haiku preload makes no outbound provider calls (capture=%s)", capture => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", String.raw`
    import assert from "node:assert/strict";
    import childProcess from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    import { promisify } from "node:util";
    let requests = 0;
    let authCommands = 0;
    process.env.MONGODB_URI = "mongodb://localhost:27117/goc_e2e";
    if (process.argv[1] === "true") process.env.BASELINE_VECTOR = JSON.stringify(Array(768).fill(0.5));
    childProcess.execFile = () => { authCommands++; throw Error("Live ADC called"); };
    syncBuiltinESMExports();
    globalThis.fetch = () => { requests++; throw Error("Live HTTP called"); };
    await import("./e2e/haiku-fixture.mjs");

    const auth = () => promisify(childProcess.execFile)("gcloud", ["auth", "application-default", "print-access-token"]);
    const vertex = () => fetch("https://aiplatform.googleapis.com/v1/projects/example/locations/global/publishers/google/models/gemini-embedding-2:embedContent");
    if (process.env.BASELINE_VECTOR) {
      assert.equal((await auth()).stdout, "fixture");
      assert.equal((await (await vertex()).json()).embedding.values.length, 768);
    } else {
      await assert.rejects(auth, /Vertex credentials unavailable/);
      await assert.rejects(vertex, /Outbound HTTP blocked/);
    }
    const vision = await fetch("https://api.anthropic.com/v1/messages", {
      body: JSON.stringify({ model: "claude-sonnet-5-5", output_config: { format: { schema: { properties: { slots: {} } } } } }),
    });
    assert.equal(vision.status, 200);
    await assert.rejects(fetch("https://api.anthropic.com/v1/messages", {
      body: JSON.stringify({}),
    }), /Unrecognized Anthropic request/);
    for (const url of ["https://api.stripe.com/v1/checkout/sessions", "https://api.voyageai.com/v1/embeddings",
      "https://fonts.googleapis.com/css", "https://images.example.test/photo.jpg"]) {
      await assert.rejects(fetch(new Request(url)), /Outbound HTTP blocked/);
    }
    assert.equal(requests, 0);
    assert.equal(authCommands, 0);
  `, String(capture)], {
    env: { ...process.env, BASELINE_VECTOR: "", NODE_OPTIONS: "" },
    encoding: "utf8",
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});

test("fixture MongoDB accepts a single local seed and disables replica discovery", () => {
  const uri = fixtureMongoUri("mongodb://localhost:27117/goc_e2e?replicaSet=local&DIRECTCONNECTION=false");
  expect(new URL(uri).searchParams.get("directConnection")).toBe("true");
  expect(new URL(uri).searchParams.has("DIRECTCONNECTION")).toBe(false);
  expect(() => fixtureMongoUri("mongodb://localhost/goc_e2e?proxyHost=remote.example")).toThrow("proxies are blocked");
  for (const remote of ["mongodb+srv://cluster.example/goc_e2e", "mongodb://192.0.2.1/goc_e2e",
    "mongodb://localhost:27017,remote.test:27017/goc_e2e"]) {
    expect(() => fixtureMongoUri(remote)).toThrow("loopback");
  }
});

test("fixture local HTTP cannot follow redirects out of the loopback origin", async () => {
  const guarded = fixtureFetch((input: string, init: RequestInit | undefined) => {
    expect(input).toBe("http://127.0.0.1:4417/");
    expect(init?.redirect).toBe("manual");
    return Response.redirect("https://example.test/");
  }, () => undefined);
  expect((await guarded("http://127.0.0.1:4417/")).status).toBe(302);
});

test("Playwright applies the preload and local proxy to both fixture servers", () => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    const { default: config } = await import("./playwright.config.ts");
    assert.equal(config.webServer.length, 2);
    for (const server of config.webServer) {
      assert.match(server.env.NODE_OPTIONS, /haiku-fixture[.]mjs/);
      assert.equal(server.env.NEXT_TELEMETRY_DISABLED, "1");
    }
    assert.equal(config.webServer[0].env.STRIPE_SECRET_KEY, "");
    assert.equal(config.webServer[1].env.STRIPE_SECRET_KEY, "sk_test_fixture");
    assert.equal(config.use.launchOptions.proxy.server, "http://127.0.0.1:1");
    assert.equal(config.use.serviceWorkers, "block");
    assert.equal(new URL(process.env.MONGODB_URI).searchParams.get("directConnection"), "true");
  `], {
    env: { ...process.env, NODE_OPTIONS: "", MONGODB_URI: "mongodb://localhost/goc_e2e",
      ZEN_E2E_FIXTURE_HAIKU: "1", STRIPE_SECRET_KEY: "", STRIPE_FORWARD: "1" },
    encoding: "utf8",
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});
