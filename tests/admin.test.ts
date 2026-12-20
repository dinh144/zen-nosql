import { afterAll, expect, test, vi } from "vitest";
import { client, orders, usage, inventory, products } from "../lib/db.ts";
import { adminReport } from "../lib/reports.ts";
import * as embeddings from "../lib/embed.ts";
import { compareSearch, mongoEvidence, previewHold } from "../lib/evidence.ts";
import { ranking, searchEvidence } from "../lib/search.ts";
import type { Product, Slot } from "../lib/model.ts";

afterAll(() => client.close());

test("Vietnam midnight window separates held amounts from paid sales and AI calls", async () => {
  const id = crypto.randomUUID();
  const now = new Date("2000-02-07T00:30:00+07:00");
  const start = new Date("2000-02-01T00:00:00+07:00");
  const line = { seller: id, sku: id, price: 10, qty: 2, category: "lamp" as const, name: "Lamp", image: "/item-0.webp" };
  try {
    const states = ["paid", "shipped", "held", "cancelled", "expired", "paid", "paid"] as const;
    await orders.insertMany(states.map((state, i) => ({
      buyer: id, state, _id: id + i,
      lines: i === 2 ? [{ ...line, sku: "held", qty: 20 }] : [line, line],
      total: i === 2 ? 200 : 40,
      created: [start, now, now, now, now, new Date(start.getTime() - 1), new Date(now.getTime() + 1)][i],
    })));
    await usage.insertOne({ _id: id, buyer: id, model: "test", operation: "photo", input: 1, output: 2, costUSD: 0.01, created: start });
    const report = await adminReport(now);
    expect(report.days[0]).toEqual({ date: "2000-02-01", count: 1, held: 0, amount: 40, reserved: 0, movingAverage: 2 / 7, cumulative: 1 });
    expect(report.days[6]).toEqual({ date: "2000-02-07", count: 1, held: 1, amount: 40, reserved: 200, movingAverage: 2 / 7, cumulative: 2 });
    expect(report.top).toHaveLength(1);
    expect(report.top[0].count).toBe(8);
    expect(report.shops[0].amount).toBe(80);
    expect(report.costs).toHaveLength(1);
    expect(report.costs[0]).toMatchObject({ count: 1, cost: 0.01 });
    const later = new Date("2000-03-10T00:00:00+07:00");
    for (const end of [undefined, "2000-02-31", "2000-03-11", "invalid"]) {
      const latest = await adminReport(later, end);
      expect(latest.selected).toBe(false);
      expect(latest.end).toBe("2000-02-07");
      expect(latest.days[6].count).toBe(2);
    }
    await orders.insertOne({ buyer: id, _id: id + "-new", lines: [line], total: 20, created: later, state: "held" });
    expect((await adminReport(later)).end).toBe("2000-02-07");
    expect((await adminReport(later, "2000-03-10")).days[6].reserved).toBe(20);
    await orders.updateOne({ _id: id + "-new" }, { $set: { state: "cancelled" } });
    expect((await adminReport(later)).end).toBe("2000-02-07");
    expect((await adminReport(later, "2000-03-10")).days[6].reserved).toBe(0);
    const previous = await adminReport(later, "2000-01-31");
    expect(previous.days[6]).toMatchObject({ date: "2000-01-31", count: 1 });
    expect(previous.costs).toHaveLength(0);
    const quiet = await adminReport(later, "2000-03-01");
    expect(quiet.days[0].date).toBe("2000-02-24");
    expect(quiet.days.every(day => day.count === 0 && day.held === 0)).toBe(true);
  } finally {
    await orders.deleteMany({ buyer: id });
    await usage.deleteOne({ _id: id });
  }
});

test("preview reads both stock snapshots and aborts its transaction", async () => {
  const sku = crypto.randomUUID();
  const before = { _id: sku, available: 8, held: 1 };
  try {
    await inventory.insertOne(before);
    expect(await previewHold(sku)).toEqual({ available: 8, held: 1, nextAvailable: 7, nextHeld: 2 });
    expect(await inventory.findOne({ _id: sku })).toEqual(before);
    await inventory.updateOne({ _id: sku }, { $set: { available: 0 } });
    expect(await previewHold(sku)).toBeNull();
  } finally {
    await inventory.deleteOne({ _id: sku });
  }
});

test("each ranking comparison embeds fresh text and never substitutes a stored vector on failure", async () => {
  const words = products.aggregate();
  vi.spyOn(words, "toArray").mockResolvedValue([{ name: "Lamp", sku: "G0" }]);
  const aggregate = vi.spyOn(products, "aggregate").mockReturnValue(words);
  const token = vi.spyOn(embeddings, "adc").mockResolvedValue("test");
  const embed = vi.spyOn(embeddings, "embed").mockRejectedValue(new Error("offline"));
  try {
    const first = await compareSearch("admin", "orange dome", "lamp");
    const second = await compareSearch("admin");
    expect(embed).toHaveBeenCalledTimes(2);
    expect(embed).toHaveBeenCalledWith(first.query, "test", "RETRIEVAL_QUERY", "admin", "comparison");
    expect(first.query).toBe("orange dome Lamp");
    expect(first.fallback).toBe(true);
    expect(first.hybrid).toBeNull();
    expect(first.scoreFusion).toBeNull();
    expect(second.hybrid).toBeNull();
    expect(second.scoreFusion).toBeNull();
  } finally {
    aggregate.mockRestore();
    token.mockRestore();
    embed.mockRestore();
  }
});

test("a missing attribute match cannot become a category-only ranking", async () => {
  const words = products.aggregate();
  vi.spyOn(words, "toArray").mockResolvedValue([]);
  const aggregate = vi.spyOn(products, "aggregate").mockReturnValue(words);
  const token = vi.spyOn(embeddings, "adc").mockRejectedValue(new Error("unexpected embedding"));
  try {
    const result = await compareSearch("admin", "zzqvnoresult mouse", "mouse");
    expect(result).toMatchObject({ keywords: [], hybrid: [], scoreFusion: [], fallback: false });
    expect(aggregate.mock.calls[0][0]?.[0]).toMatchObject({ $search: { compound: {
      minimumShouldMatch: 1, should: [{ text: { query: "zzqvnoresult" } }],
    } } });
    expect(token).not.toHaveBeenCalled();
  } finally {
    aggregate.mockRestore();
    token.mockRestore();
  }
});

const slot: Slot = { category: "mouse", attributes: "graphite", uncertain: false, box: [0, 0, 1, 1] };

test("ranking keeps legacy inputs and applies weights to active branches only", () => {
  const words = ranking(slot);
  const vector = [0.5];
  const crop = [{ $vectorSearch: { index: "multimodal", queryVector: vector } }];
  const semantic = [{ $vectorSearch: { index: "semantic", query: { text: "graphite" } } }];
  expect(ranking(slot, undefined, true, false, { fusion: "score" })).toEqual(words);
  expect(ranking(slot, vector)[0]).toMatchObject({ $rankFusion: { input: { pipelines: {
    words, visual: [{ $vectorSearch: { index: "multimodal", queryVector: vector } }],
  } } } });
  expect(ranking(slot, undefined, true, false, { weights: { words: 2, visual: 5, crop: 0 }, extraBranches: { crop } })[0])
    .toEqual({ $rankFusion: { input: { pipelines: { words, crop } }, combination: { weights: { words: 2, crop: 0 } }, scoreDetails: true } });
  expect(ranking(slot, vector, true, "sku", { fusion: "score", weights: { visual: 3 }, extraBranches: { semantic } }))
    .toMatchObject([
      { $scoreFusion: { input: { normalization: "minMaxScaler", pipelines: { words: expect.any(Array), visual: expect.any(Array), semantic } },
        combination: { method: "avg", weights: { visual: 3 } }, scoreDetails: true } },
      { $sort: { score: { $meta: "score" }, "variants.sku": 1, _id: 1 } },
      { $limit: 40 },
    ]);
});

test("search evidence keeps branch ranks and raw scores distinct", () => {
  const product: Product = { _id: "P1", seller: "shop", name: "Mouse", description: "Graphite mouse", category: "mouse",
    attributes: { finish: "graphite" }, images: [], variants: [] };
  expect(searchEvidence({ ...product, details: { details: [
    { inputPipelineName: "words", rank: 2 }, { inputPipelineName: "visual", rank: "not found" },
  ] } })).toMatchObject({ words: 2, finish: "graphite" });
  const scored = searchEvidence({ ...product, details: { details: [
    { inputPipelineName: "words", inputPipelineRawScore: null }, { inputPipelineName: "visual", inputPipelineRawScore: 0 },
  ] } });
  expect(scored).toMatchObject({ visualScore: 0 });
  expect(scored).not.toHaveProperty("wordsScore");
  expect(scored).not.toHaveProperty("visual");
});

test.each([
  { label: "a nonzero score", visualScore: 0.75, visualHits: null, fallback: false },
  { label: "a zero score with a visual hit", visualScore: 0, visualHits: [{ _id: "P1" }], fallback: false },
  { label: "a zero score without visual hits", visualScore: 0, visualHits: [], fallback: true },
])("comparison shares one vector and handles $label when rank fusion fails", async ({ visualScore, visualHits, fallback }) => {
  const vector = Array<number>(768).fill(0.5);
  const keywordHit = { sku: "K1", name: "Keyword result" };
  const scoreHit = { sku: "S1", name: "Score result", details: { details: [
    { inputPipelineName: "words", inputPipelineRawScore: 2 }, { inputPipelineName: "visual", inputPipelineRawScore: visualScore, details: [] },
  ] } };
  const token = vi.spyOn(embeddings, "adc").mockResolvedValue("test");
  const embed = vi.spyOn(embeddings, "embed").mockResolvedValue(vector);
  const keywordCursor = products.aggregate();
  const scoreCursor = products.aggregate();
  const visualCursor = products.aggregate();
  vi.spyOn(keywordCursor, "toArray").mockResolvedValue([keywordHit]);
  vi.spyOn(scoreCursor, "toArray").mockResolvedValue([scoreHit]);
  vi.spyOn(visualCursor, "toArray").mockResolvedValue(visualHits ?? []);
  const aggregate = vi.spyOn(products, "aggregate").mockImplementation((pipeline = []) => {
    const stage = pipeline[0];
    if (stage.$rankFusion) throw new Error("rank fusion unavailable");
    if (stage.$vectorSearch) return visualCursor;
    return stage.$scoreFusion ? scoreCursor : keywordCursor;
  });
  try {
    const result = await compareSearch("admin");
    expect(embed).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ fallback, hybrid: null,
      keywords: [{ ...keywordHit, words: 1 }], scoreFusion: fallback ? null : [{ sku: "S1", words: null, visual: null, wordsScore: 2, visualScore }] });
    expect(aggregate).toHaveBeenCalledTimes(visualHits === null ? 3 : 4);
    const fusions = aggregate.mock.calls.flatMap(([pipeline]) => {
      const stage = pipeline?.[0];
      const fusion = stage?.$rankFusion ?? stage?.$scoreFusion;
      return fusion ? [fusion] : [];
    });
    expect(fusions).toHaveLength(2);
    for (const fusion of fusions) expect(fusion.input.pipelines.visual[0].$vectorSearch.queryVector).toBe(vector);
    if (visualHits !== null) expect(aggregate.mock.calls[3]?.[0]?.[0]).toEqual(fusions[1].input.pipelines.visual[0]);
  } finally {
    aggregate.mockRestore();
    token.mockRestore();
    embed.mockRestore();
  }
});

test("admin evidence exposes search metadata and counters without seller identifiers", async () => {
  const result = await mongoEvidence();
  expect(result.sourceSku).toBe("G4");
  expect(result.plan?.index).toBe("lines.seller_1_created_-1");
  expect(result.plan?.returned).toBe(10);
  expect(result.cursorPlan).toMatchObject({
    index: "lines.seller_1_created_-1__id_-1", returned: 11, blockingSort: false,
  });
  expect(result.cursorPlan!.keys).toBeGreaterThanOrEqual(11);
  expect(result.cursorPlan!.examined).toBeGreaterThanOrEqual(11);
  expect(result).not.toHaveProperty("seller");
  if (result.retrieval) {
    expect(result.retrieval.winningSku).toBe(result.sku);
    if (!result.retrieval.hybrid) expect(result.retrieval.visual).toBeNull();
    if (result.index === "not-configured") expect(result.retrieval).toMatchObject({ semantic: null, semanticScore: null });
  }
});

test("the epoch week counts provider calls but never quota reservations", async () => {
  const buyer = crypto.randomUUID();
  const call = { buyer, input: 0, output: 0, created: new Date(0), costUSD: 0 };
  try {
    await usage.insertMany([
      { ...call, _id: buyer, model: "quota", admissions: [] },
      { ...call, _id: buyer + "-call", model: buyer },
    ]);
    const report = await adminReport(new Date(), "1970-01-01");
    expect(report.costs.some(row => row._id.model === "quota")).toBe(false);
    expect(report.costs.find(row => row._id.model === buyer)?.count).toBe(1);
  } finally {
    await usage.deleteMany({ buyer });
  }
});

test("the selected week uses current state and excludes only recorded Stripe tests", async () => {
  const buyer = crypto.randomUUID();
  const created = new Date("1996-03-01T18:00:00Z");
  const line = { seller: buyer, sku: buyer, price: 5000, qty: 1, category: "lamp" as const, name: "Lamp", image: "/item-0.webp" };
  const order = { buyer, created, lines: [line], total: line.price, state: "paid" as const };
  try {
    await orders.insertMany([
      { ...order, _id: buyer, stripeTest: true },
      { ...order, _id: buyer + "-latest-test", stripeTest: true, created: new Date("1996-03-10T06:00:00Z") },
      { ...order, _id: buyer + "-legacy", stripeSession: "cs_test_unclassified" },
      { ...order, _id: buyer + "-held", state: "held" },
    ]);
    const asOf = new Date("1996-03-11T06:00:00Z");
    expect((await adminReport(asOf)).end).toBe("1996-03-10");
    expect((await adminReport(asOf, undefined, true)).end).toBe("1996-03-02");
    const read = (exclude = false) => adminReport(new Date(), "1996-03-02", exclude);
    const all = await read();
    expect(all.days[6]).toMatchObject({ count: 2, amount: 10000, held: 1 });
    expect(all.tests).toMatchObject({ count: 1, amount: 5000 });
    const filtered = await read(true);
    expect(filtered.days[6]).toMatchObject({ count: 1, amount: 5000, held: 1 });
    expect(filtered.top[0].count).toBe(1);
    expect(filtered.shops[0].amount).toBe(5000);
    await orders.updateOne({ _id: buyer + "-held" }, { $set: { state: "cancelled" } });
    expect((await read()).days[6]).toMatchObject({ count: 2, held: 0, reserved: 0 });
  } finally {
    await orders.deleteMany({ buyer });
  }
});
