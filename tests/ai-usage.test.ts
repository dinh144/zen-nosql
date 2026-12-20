import { execFileSync } from "node:child_process";
import { APIConnectionError } from "@anthropic-ai/sdk";
import { adminReport } from "../lib/reports.ts";
import { planSetEdit } from "../lib/set-intent-provider.ts";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { costUSD, recordAiUsage } from "../lib/ai-usage.ts";
import { embed, embedImage } from "../lib/embed.ts";
import { client, db, usage } from "../lib/db.ts";
import { detect } from "../lib/vision.ts";

beforeAll(() => { vi.stubEnv("ANTHROPIC_API_KEY", "fixture"); });
afterAll(() => {
  vi.unstubAllEnvs();
  return client.close();
});

test("mixed embedding inputs bill image tokens once and unmetered attempts remain free", async () => {
  const buyer = crypto.randomUUID();
  try {
    await recordAiUsage(buyer, "photo", "gemini-embedding-2", 1_000_000, 0, 400_000);
    await recordAiUsage(buyer, "photo", "gemini-embedding-2", undefined, 0, 400_000);
    expect(await usage.findOne({ buyer, input: 1_000_000 })).toMatchObject({ costUSD: 0.3, output: 0 });
    expect(await usage.findOne({ buyer, unmetered: true })).toMatchObject({ costUSD: 0, input: 0, output: 0 });
    expect(costUSD("gemini-embedding-2", 1_000_000, 0)).toBe(0.2);
    expect(costUSD("gemini-embedding-2", 1_000_000, 0, 1_000_000)).toBe(0.45);
    expect(costUSD("claude-haiku-5-5", 1_000_000, 1_000_000)).toBe(0.6);
    expect(costUSD("unpriced", 1_000_000, 1_000_000)).toBe(0);
  } finally {
    await usage.deleteMany({ buyer });
  }
});

test("vision charges for Sonnet responses including refusals and truncated output", async () => {
  const buyer = crypto.randomUUID();
  const slots = [{ category: "lamp", box: [0.1, 0.2, 0.3, 0.7], attributes: "orange", uncertain: false }];
  const reply = (stop_reason: string, text: string) => Response.json({
    content: [{ type: "text", text }], stop_reason, usage: { input_tokens: 50, output_tokens: 20 },
  });
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(reply("end_turn", JSON.stringify({ slots })))
    .mockResolvedValueOnce(reply("refusal", "I cannot comply."))
    .mockResolvedValueOnce(reply("max_tokens", '{"slots":['));
  vi.stubGlobal("fetch", request);
  try {
    const photo = Buffer.from("fixture");
    expect(await detect(photo, buyer)).toEqual(slots);
    await expect(detect(photo, buyer)).rejects.toThrow("No structured photo detection");
    await expect(detect(photo, buyer)).rejects.toThrow("No structured photo detection");
    const body = JSON.parse(String(request.mock.calls[0][1]?.body));
    expect(body).toMatchObject({ model: "claude-sonnet-5-5", output_config: { format: { type: "json_schema" } } });
    for (const key of ["temperature", "thinking", "tool_choice"]) expect(body).not.toHaveProperty(key);
    expect(await usage.find({ buyer }).toArray()).toMatchObject(Array.from({ length: 3 }, () => ({
      model: "claude-sonnet-5-5", operation: "photo", input: 50, output: 20, costUSD: 0.0003,
    })));
  } finally {
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});

test("billable planner embeddings record provider token counts under the buyer", async () => {
  const buyer = crypto.randomUUID();
  const request = vi.fn<typeof fetch>(async () => Response.json({
    embedding: { values: Array(768).fill(0.1) }, usageMetadata: { promptTokenCount: 10 },
  }));
  vi.stubGlobal("fetch", request);
  try {
    expect(await embed("lamp", "fixture", "RETRIEVAL_QUERY", buyer, "set-edit")).toHaveLength(768);
    expect(request.mock.calls[0][0]).toMatch(/^https:\/\/aiplatform\.googleapis\.com\/.*\/locations\/global\/publishers\/google\/models\/gemini-embedding-2:embedContent$/);
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({
      content: { parts: [{ text: "task: search result | query: lamp" }] }, outputDimensionality: 768,
    });
    expect(await usage.findOne({ buyer })).toMatchObject({
      operation: "set-edit", model: "gemini-embedding-2", input: 10, output: 0, costUSD: 0.000002,
    });
  } finally {
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});

test.each([undefined, "desk lamp"])("image embeddings meter each input modality (text=%s)", async text => {
  const buyer = crypto.randomUUID();
  const jpeg = Buffer.from([255, 216, 255]);
  const textTokens = text ? 12 : 0;
  const request = vi.fn<typeof fetch>(async () => Response.json({
    embedding: { values: Array(768).fill(0.1) }, usageMetadata: {
      promptTokenCount: 258 + textTokens,
      promptTokensDetails: [{ modality: "IMAGE", tokenCount: 258 }, ...(text ? [{ modality: "TEXT", tokenCount: textTokens }] : [])],
    },
  }));
  vi.stubGlobal("fetch", request);
  try {
    await embedImage(jpeg, "fixture", buyer, "index", text);
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({
      content: { parts: [
        { inlineData: { mimeType: "image/jpeg", data: jpeg.toString("base64") } },
        ...(text ? [{ text: "title: none | text: desk lamp" }] : []),
      ] }, outputDimensionality: 768,
    });
    const row = await usage.findOne({ buyer });
    expect(row).toMatchObject({ model: "gemini-embedding-2", input: 258 + textTokens, output: 0 });
    expect(row?.costUSD).toBeCloseTo(text ? 0.0001185 : 0.0001161, 12);
  } finally {
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});

test("embedding failures and missing usage are counted once without invented charges", async () => {
  const buyer = crypto.randomUUID();
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ embedding: { values: Array(768).fill(0.1) } }))
    .mockResolvedValueOnce(Response.json({ embedding: { values: Array(767).fill(0.1) } })));
  try {
    await expect(embed("lamp", "fixture", "RETRIEVAL_QUERY", buyer, "comparison")).rejects.toThrow("503");
    await embedImage(Buffer.from([255, 216, 255]), "fixture", buyer, "index");
    await expect(embed("lamp", "fixture", "RETRIEVAL_DOCUMENT", buyer, "photo")).rejects.toThrow("Invalid embedding");
    const rows = await usage.find({ buyer }).sort({ operation: 1 }).toArray();
    expect(rows).toMatchObject([
      { operation: "comparison", unmetered: true, costUSD: 0 },
      { operation: "index", unmetered: true, costUSD: 0 },
      { operation: "photo", unmetered: true, costUSD: 0 },
    ]);
  } finally {
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});

test("repeated free-form planning keeps the validated commands and invalidates on a changed pin", async () => {
  const buyer = crypto.randomUUID();
  const reply = (commands: unknown[]) => Response.json({
    stop_reason: "end_turn",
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
    expect(await usage.findOne({ buyer, cacheHit: { $ne: true } })).toMatchObject({
      model: "claude-sonnet-5-5", operation: "set-edit", costUSD: 0.00011,
    });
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
      return Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ commands: [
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
    stop_reason: "end_turn",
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
    await expect(plan("en")).rejects.toThrow(APIConnectionError);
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
