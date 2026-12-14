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
    await embed("lamp", "fixture", "RETRIEVAL_QUERY", buyer);
    expect(await usage.findOne({ buyer })).toMatchObject({
      operation: "set-edit", model: "gemini-embedding-001", input: 10, output: 0, costUSD: 0.0000015,
    });
  } finally {
    vi.unstubAllGlobals();
    await usage.deleteMany({ buyer });
  }
});
