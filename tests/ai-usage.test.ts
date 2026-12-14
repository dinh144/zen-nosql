import { execFileSync } from "node:child_process";
import { adminReport } from "../lib/reports.ts";
import { planSetEdit } from "../lib/set-intent-provider.ts";
import { afterAll, expect, test, vi } from "vitest";
import { aiUsageAllowed } from "../lib/ai-usage.ts";
import { embed } from "../lib/embed.ts";
import { client, db, usage } from "../lib/db.ts";

afterAll(() => client.close());

test("concurrent attempts reserve exactly the operation limit", async () => {
  const buyer = crypto.randomUUID();
  try {
    const admitted = await Promise.all(
      Array.from({ length: 24 }, () => aiUsageAllowed(buyer, "catalogue")),
    );
    expect(admitted.filter(Boolean)).toHaveLength(12);
    expect(await aiUsageAllowed(buyer, "catalogue")).toBe(false);
    expect(await aiUsageAllowed(buyer, "photo")).toBe(true);
    const corrections = await Promise.all(
      Array.from({ length: 24 }, () => aiUsageAllowed(buyer, "correction")),
    );
    expect(corrections.filter(Boolean)).toHaveLength(12);
    expect(await aiUsageAllowed(buyer, "correction")).toBe(false);
    expect(await aiUsageAllowed(buyer, "photo")).toBe(true);
    await usage.updateOne({ buyer, operation: "catalogue" }, {
      $set: { "admissions.0.at": new Date(0) },
    });
    expect(await aiUsageAllowed(buyer, "catalogue")).toBe(true);
    expect(await aiUsageAllowed(buyer, "catalogue")).toBe(false);
  } finally {
    await usage.deleteMany({ buyer });
  }
});

test("billable planner embeddings record provider token counts under the buyer", async () => {
  const buyer = crypto.randomUUID();
  vi.stubGlobal("fetch", async () => Response.json({
    predictions: [{ embeddings: { statistics: { token_count: 10 }, values: Array(256).fill(0.1) } }],
  }));
  try {
    await embed("lamp", "fixture", "RETRIEVAL_QUERY", buyer, "set-edit");
    expect(await usage.findOne({ buyer })).toMatchObject({
      operation: "set-edit", model: "gemini-embedding-001", input: 10, output: 0, costUSD: 0.0000015,
    });
  } finally {
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});

test("embedding failures and missing usage are counted once without invented charges", async () => {
  const buyer = crypto.randomUUID();
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ predictions: [{ embeddings: { values: Array(256).fill(0) } }] })));
  try {
    await expect(embed("lamp", "fixture", "RETRIEVAL_QUERY", buyer, "comparison")).rejects.toThrow("503");
    await embed("lamp", "fixture", "RETRIEVAL_DOCUMENT", buyer, "index");
    const rows = await usage.find({ buyer }).sort({ operation: 1 }).toArray();
    expect(rows).toMatchObject([
      { operation: "comparison", unmetered: true, costUSD: 0 },
      { operation: "index", unmetered: true, costUSD: 0 },
    ]);
  } finally {
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});

test("repeated free-form planning keeps the validated commands and invalidates on a changed pin", async () => {
  const buyer = crypto.randomUUID();
  const reply = (commands: unknown[]) => Response.json({
    content: [{ type: "text", text: JSON.stringify({ commands }) }], usage: { input_tokens: 5, output_tokens: 10 },
  });
  const change = [{ tool: "swap", slot: 1, mode: "cheaper" }];
  const request = vi.fn().mockResolvedValueOnce(reply(change)).mockResolvedValueOnce(reply([]));
  vi.stubGlobal("fetch", request);
  const plan = (pinned: boolean) => planSetEdit(buyer, "Try a cheaper lamp", [
    { category: "lamp", cue: "", finishes: [], pinned },
  ], 5000000, { budget: 4000000, total: 3200000 }, "en");
  try {
    expect(await plan(false)).toEqual(change);
    expect(await plan(false)).toEqual(change);
    expect(await plan(true)).toEqual([]);
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});

test("two fresh processes reuse the same free-form commands and shortlist, recording a free hit", async () => {
  const buyer = crypto.randomUUID();
  const run = (offline: boolean) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    import { planSetEdit } from "./lib/set-intent-provider.ts";
    import { example } from "./lib/search.ts";
    import { solvePlan } from "./lib/match.ts";
    import { client, db } from "./lib/db.ts";
    if (db.databaseName !== "goc_unit") throw Error("Expected goc_unit");
    globalThis.fetch = async () => {
      if (${offline}) throw Error("The second process must not call Claude");
      return Response.json({ content: [{ type: "text", text: JSON.stringify({ commands: [
        { tool: "set_budget", budget: 3500000 }, { tool: "keep", slot: 2 }
      ] }) }], usage: {input_tokens: 10, output_tokens: 5} });
    };
    try {
      const groups = await example();
      const slots = groups.map(({category}) => ({category, cue: "", finishes: [], pinned: false}));
      const commands = await planSetEdit("${buyer}", ${offline ? '"  KEEP   the shelf, cap spending at 3.5 million "' : '"Keep the shelf, cap spending at 3.5 million"'},
        slots, 5000000, {budget: 4000000, total: 3720000}, "en");
      const pins = groups.map((g,i) => commands.some(c => c.tool === "keep" && c.slot === i+1) ? g.offers[0] : null);
      const plan = solvePlan(groups, pins, commands.find(c => c.tool === "set_budget").budget);
      console.log(JSON.stringify({ commands, combinations: plan.combinations, items: plan.items.map(o=>o.sku),
        shortlist: groups.map((g,i)=>pins[i] ? [pins[i].sku] : g.offers.map(o=>o.sku)) }));
    } finally { await client.close() }
  `], { encoding: "utf8" }));
  try {
    const first = run(false);
    expect(first.items).toHaveLength(4);
    const second = run(true);
    expect(second).toEqual(first);
    console.log("Fresh processes, matching shortlist and selection", JSON.stringify(second));
    expect(await usage.findOne({ buyer, cacheHit: true })).toMatchObject({ input: 0, output: 0, costUSD: 0 });
  } finally {
    await usage.deleteMany({ buyer });
  }
}, 15000);

test("language, catalogue revision and expiry invalidate interpretations and failures are never stored", async () => {
  const buyer = crypto.randomUUID();
  const cache = db.collection<{ _id: string; expiresAt: Date; commands: unknown[] }>("studioIntents");
  const swap = [{ tool: "swap", slot: 1, mode: "cheaper" }];
  const response = (commands: unknown[]) => Response.json({
    content: [{ type: "text", text: JSON.stringify({ commands }) }], usage: { input_tokens: 5, output_tokens: 10 },
  });
  const fetch = vi.fn(async () => response(swap)).mockRejectedValueOnce(Error("offline"))
    .mockResolvedValueOnce(response([])).mockResolvedValueOnce(response([{ tool: "purchase" }]));
  vi.stubGlobal("fetch", fetch);
  const plan = (language: "vi" | "en") => planSetEdit(buyer, "A less expensive lamp", [
    { category: "lamp", pinned: false, cue: "", finishes: [] },
  ], 5000000, { budget: 4000000, total: 3720000 }, language);
  vi.stubEnv("CATALOGUE_REVISION", buyer);
  try {
    await expect(plan("en")).rejects.toThrow("offline");
    expect(await plan("en")).toEqual([]);
    expect(await plan("en")).toBeNull();
    expect(await plan("en")).toEqual(swap);
    expect(await plan("en")).toEqual(swap);
    expect(fetch).toHaveBeenCalledTimes(4);
    await plan("vi");
    vi.stubEnv("CATALOGUE_REVISION", buyer + "-next");
    await plan("vi");
    expect(fetch).toHaveBeenCalledTimes(6);
    const row = await cache.findOne({ commands: swap }, { sort: { expiresAt: -1 } });
    expect(row!.expiresAt.getTime() - Date.now()).toBeGreaterThan(6 * 86400000);
    expect(Object.keys(row!).sort()).toEqual(["_id", "commands", "expiresAt"]);
    await cache.updateOne({ _id: row!._id }, { $set: { expiresAt: new Date(0) } });
    await plan("vi");
    expect(fetch).toHaveBeenCalledTimes(7);
    const at = new Date("2003-04-01T00:00:00+07:00");
    await usage.updateMany({ buyer }, { $set: { created: at } });
    const report = await adminReport(at, "2003-04-01");
    expect(report.costs.find(r => r._id.operation === "set-edit")).toMatchObject({ count: 7, cacheHits: 1, unmetered: 1 });
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});
