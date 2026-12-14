import { planSetEdit } from "../lib/set-intent-provider.ts";
import { afterAll, expect, test, vi } from "vitest";
import { aiUsageAllowed } from "../lib/ai-usage.ts";
import { embed } from "../lib/embed.ts";
import { client, usage } from "../lib/db.ts";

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
  ], 5000000, { budget: 4000000, total: 3200000 });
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
