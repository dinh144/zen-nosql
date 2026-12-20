import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Document } from "mongodb";
import type { Slot } from "../lib/model.ts";

const { aggregate, createIndex, listIndexes, list, next, embed } = vi.hoisted(() => ({
  aggregate: vi.fn<(pipeline: Document[]) => { toArray(): Promise<Document[]>; next?(): Promise<Document | null> }>(),
  createIndex: vi.fn(), listIndexes: vi.fn(), list: vi.fn(), next: vi.fn(), embed: vi.fn(),
}));

vi.mock("../lib/db.ts", () => ({
  products: {
    aggregate, listSearchIndexes: listIndexes, createSearchIndex: createIndex,
    findOne: async () => ({ ...slot, attributes: { finish: "white", shape: "dome" }, category: "lamp", embedding2: [1] }),
    find: () => ({ sort: () => ({ limit: () => ({ toArray: async () => [] }) }) }),
  },
  inventory: { find: () => ({ toArray: async () => [] }) },
  client: { withSession: async () => { throw Error("No stock fixture"); } },
  noVectors: { embedding: 0, embedding2: 0 },
}));
vi.mock("../lib/embed.ts", () => ({ adc: async () => "fixture", embed }));
vi.mock("../lib/seller-orders.ts", () => ({ sellerOrders: vi.fn(), sellerOrderPage: vi.fn(), sellerOrderCursor: vi.fn() }));

const slot: Slot = { category: "mouse", attributes: "graphite claw grip", box: [0, 0, 1, 1], uncertain: false };
const row = (name: string) => ({ ...slot, images: [], variants: [], details: { details: [{ inputPipelineName: name, rank: 1 }] } });
const results = (...rows: Document[]) => ({ toArray: async () => rows, next: async () => rows[0] ?? null });
const ready = { name: "semantic", status: "READY", queryable: true };

const adminHit = (_id: string, ...details: Document[]) => ({ _id, sku: _id, name: "Fixture mouse", details: { details } });
const adminRank = (inputPipelineName: string, rank: number | "NA", value?: number) => ({
  inputPipelineName, rank, ...(rank !== "NA" && { value, weight: 1, details: [] }),
});
const adminScore = (inputPipelineName: string, inputPipelineRawScore: number, value: number, matched = true) => ({
  inputPipelineName, inputPipelineRawScore, value, weight: 1, ...(matched && { details: [] }),
});

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv("ZEN_AUTOEMBED", "1");
  listIndexes.mockReturnValue({ toArray: list, next });
  next.mockResolvedValue(ready);
  embed.mockResolvedValue([1]);
  aggregate.mockReturnValue(results(row("visual")));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test.each(["not-configured", "not-ready", "unavailable"] as const)("admin uses exactly two branches when semantic is %s", async index => {
  if (index === "not-configured") vi.stubEnv("ZEN_AUTOEMBED", "0");
  if (index === "not-ready") next.mockResolvedValue({ ...ready, queryable: false });
  if (index === "unavailable") next.mockRejectedValue(Error("fixture listSearchIndexes denied"));
  aggregate.mockImplementation(pipeline => pipeline[0].$scoreFusion
    ? results(adminHit("P1", adminScore("visual", 0.75, 0.9))) : results(adminHit("P1", adminRank("visual", 2))));
  const { compareSearch, mongoEvidence } = await import("../lib/evidence.ts");
  expect(await compareSearch("admin")).toMatchObject({ index, rankSemantic: "not-run", scoreSemantic: "not-run", fallback: false });
  expect(await mongoEvidence()).toMatchObject({ index, semantic: "not-run", retrieval: { semantic: null, semanticScore: null } });
  expect(listIndexes).toHaveBeenCalledTimes(index === "not-configured" ? 0 : 1);
  const fusions = aggregate.mock.calls.flatMap(([pipeline]) => [pipeline[0].$rankFusion ?? pipeline[0].$scoreFusion].filter(Boolean));
  expect(fusions).toHaveLength(3);
  for (const fusion of fusions) {
    expect(Object.keys(fusion.input.pipelines)).toEqual(["words", "visual"]);
    expect(fusion.combination.weights).toEqual({ words: 1, visual: 1 });
  }
});

test.each(["zzqvnoresult", "wireless mouse", "chuột không dây"])("category alone does not ground an admin search for %s", async text => {
  aggregate.mockReturnValue(results());
  const { compareSearch } = await import("../lib/evidence.ts");
  expect(await compareSearch("admin", text, "mouse")).toMatchObject({ keywords: [], hybrid: [], scoreFusion: [] });
  const compound = aggregate.mock.calls[0][0][0].$search.compound;
  expect(compound.minimumShouldMatch).toBe(1);
  expect(compound.should[0].text.query).not.toMatch(/mouse|chuột/i);
  expect(embed).not.toHaveBeenCalled();
  expect(aggregate).toHaveBeenCalledTimes(1);
});

test("admin falls back to keywords when ready semantic and visual branches contribute nothing", async () => {
  aggregate.mockImplementation(pipeline => {
    const stage = pipeline[0];
    if (stage.$rankFusion) return results(
      adminHit("P1", adminRank("words", 1), adminRank("visual", "NA"), adminRank("semantic", "NA")),
    );
    if (stage.$scoreFusion) return results(
      adminHit("P1", adminScore("words", 2, 1), adminScore("visual", 0, 0, false), adminScore("semantic", 0, 0, false)),
    );
    return results(adminHit("P1"));
  });
  const { compareSearch } = await import("../lib/evidence.ts");
  expect(await compareSearch("admin")).toMatchObject({ index: "ready", fallback: true, rankSemantic: "no-contribution",
    scoreSemantic: "no-contribution", keywords: [{ sku: "P1", words: 1 }], hybrid: null, scoreFusion: null });
  expect(aggregate).toHaveBeenCalledTimes(3);
});

test("admin distinguishes a genuine visual zero from a missing visual score on another hit", async () => {
  aggregate.mockImplementation(pipeline => {
    const stage = pipeline[0];
    if (stage.$rankFusion) return results(adminHit("P1", adminRank("visual", 1), adminRank("semantic", "NA")));
    if (stage.$scoreFusion) return results(
      adminHit("P2", adminScore("words", 2, 1), adminScore("visual", 0, 0, false), adminScore("semantic", 0, 0, false)),
      adminHit("P1", adminScore("visual", 0, 0), adminScore("semantic", 0, 0, false)),
    );
    return results(adminHit("P1"));
  });
  const { compareSearch } = await import("../lib/evidence.ts");
  expect(await compareSearch("admin")).toMatchObject({ fallback: false, rankSemantic: "no-contribution",
    scoreSemantic: "no-contribution", hybrid: [{ sku: "P1", visual: 1 }],
    scoreFusion: [{ sku: "P2", visualScore: null }, { sku: "P1", visualScore: 0 }] });
  expect(aggregate.mock.calls.filter(([pipeline]) => pipeline[0].$vectorSearch)).toHaveLength(1);
});

test("admin reads native semantic-only ranks and raw scores, not normalized scores or missing-branch zeros", async () => {
  aggregate.mockImplementation(pipeline => {
    const stage = pipeline[0];
    if (stage.$rankFusion) return results(
      adminHit("P1", adminRank("words", "NA"), adminRank("visual", "NA"), adminRank("semantic", 5, 0.875)),
      adminHit("P2", adminRank("words", 2), adminRank("semantic", "NA")),
    );
    if (stage.$scoreFusion) return results(
      adminHit("P3", adminScore("visual", 0, 0, false), adminScore("semantic", 0.875, 0.5)),
      adminHit("P4", adminScore("semantic", 0, 0)),
      adminHit("P2", adminScore("semantic", 0, 0, false)),
    );
    return results(adminHit("P2"));
  });
  const { compareSearch, mongoEvidence } = await import("../lib/evidence.ts");
  expect(await compareSearch("admin")).toMatchObject({ index: "ready", rankSemantic: "contributed", scoreSemantic: "contributed",
    fallback: false, hybrid: [{ sku: "P1", visual: null, semantic: 5, semanticScore: 0.875 }, { sku: "P2", semantic: null, semanticScore: null }],
    scoreFusion: [{ sku: "P3", visualScore: null, semantic: null, semanticScore: 0.875 }, { sku: "P4", semanticScore: 0 }, { sku: "P2", semanticScore: null }],
  });
  expect(await mongoEvidence()).toMatchObject({ index: "ready", semantic: "contributed",
    retrieval: { winningSku: "P1", semantic: 5, semanticScore: 0.875 } });
  expect(embed).toHaveBeenCalledExactlyOnceWith("graphite claw grip Mouse", "fixture", "RETRIEVAL_QUERY", "admin", "comparison");
  const fusions = aggregate.mock.calls.flatMap(([pipeline]) => [pipeline[0].$rankFusion ?? pipeline[0].$scoreFusion].filter(Boolean));
  expect(fusions).toHaveLength(3);
  for (const [index, fusion] of fusions.entries()) {
    expect(Object.keys(fusion.input.pipelines)).toEqual(["words", "visual", "semantic"]);
    expect(fusion.combination.weights).toEqual({ words: 1, visual: 1, semantic: 1 });
    const stage = fusion.input.pipelines.semantic[0];
    expect(stage).toMatchObject({ $vectorSearch: { index: "semantic", model: "voyage-4-lite", path: "description",
      query: { text: expect.stringMatching(index === 2 ? / Lamp$/ : /^graphite claw grip Mouse$/) },
      filter: { category: index === 2 ? "lamp" : "mouse" } } });
  }
});

test("admin distinguishes semantic failure from no contribution and preserves required fusion", async () => {
  aggregate.mockImplementation(pipeline => {
    const stage = pipeline[0];
    if (stage.$rankFusion?.input.pipelines.semantic) throw Error("fixture semantic query failure");
    if (stage.$rankFusion) return results(adminHit("P1", adminRank("words", 1), adminRank("visual", 2)));
    if (stage.$scoreFusion) return results(adminHit("P2", adminScore("visual", 0.75, 0.9), adminScore("semantic", 0, 0, false)));
    return results(adminHit("P2"));
  });
  const { compareSearch, mongoEvidence } = await import("../lib/evidence.ts");
  expect(await compareSearch("admin")).toMatchObject({ index: "ready", rankSemantic: "fallback", scoreSemantic: "no-contribution",
    fallback: false, hybrid: [{ sku: "P1", visual: 2, semantic: null }], scoreFusion: [{ sku: "P2", semanticScore: null }] });
  expect(await mongoEvidence()).toMatchObject({ index: "ready", semantic: "fallback",
    retrieval: { winningSku: "P1", hybrid: true, visual: 2, semantic: null, semanticScore: null } });
  expect(aggregate.mock.calls.filter(([pipeline]) => pipeline[0].$rankFusion).map(([pipeline]) =>
    Object.keys(pipeline[0].$rankFusion.input.pipelines))).toEqual([
    ["words", "visual", "semantic"], ["words", "visual"], ["words", "visual", "semantic"], ["words", "visual"],
  ]);
});

test("admin reports a ready semantic index without attempting fusion when Vertex is unavailable", async () => {
  embed.mockRejectedValue(Error("fixture Vertex failure"));
  aggregate.mockReturnValue(results(adminHit("P1")));
  const { compareSearch } = await import("../lib/evidence.ts");
  expect(await compareSearch("admin")).toMatchObject({ index: "ready", rankSemantic: "not-run", scoreSemantic: "not-run",
    fallback: true, hybrid: null, scoreFusion: null, keywords: [{ sku: "P1", words: 1 }] });
  expect(aggregate).toHaveBeenCalledOnce();
});

test.each(["0", undefined])("disabled (%s) neither installs the index nor probes it", async flag => {
  vi.stubEnv("ZEN_AUTOEMBED", flag);
  const { products } = await import("../lib/db.ts");
  const { catalogueIndexes, ensureCatalogueIndexes } = await import("../lib/catalogue-indexes.ts");
  const { ranking, retrieve } = await import("../lib/search.ts");
  expect(catalogueIndexes.map(index => index.name)).toEqual(["words", "multimodal", "multimodal_float"]);
  list.mockResolvedValue([...catalogueIndexes.map(index => ({ ...index, latestDefinition: index.definition })), ready]);
  await ensureCatalogueIndexes(products);
  expect(createIndex).not.toHaveBeenCalled();
  listIndexes.mockClear();
  expect((await retrieve([slot], undefined, "buyer")).hybrid).toBe(true);
  expect(listIndexes).not.toHaveBeenCalled();
  expect(aggregate.mock.calls[0][0].slice(0, 2)).toEqual(ranking(slot, [1], true));
});

test("the flag installs only the missing optional index without adding it to required readiness", async () => {
  const { products } = await import("../lib/db.ts");
  const { catalogueIndexes, catalogueIndexesReady, ensureCatalogueIndexes } = await import("../lib/catalogue-indexes.ts");
  const required = catalogueIndexes.filter(index => index.name !== "semantic").map(index => ({
    ...index, latestDefinition: index.definition, status: "READY", queryable: true,
  }));
  list.mockResolvedValue(required);
  await ensureCatalogueIndexes(products);
  expect(createIndex).toHaveBeenCalledExactlyOnceWith({ name: "semantic", type: "vectorSearch", definition: { fields: [
    { type: "autoEmbed", path: "description", modality: "text", model: "voyage-4-lite", numDimensions: 256, similarity: "cosine", quantization: "scalar" },
    { type: "filter", path: "category" },
  ] } });
  expect(catalogueIndexesReady(required)).toBe(true);
  expect(catalogueIndexesReady([...required, { ...ready, status: "BUILDING", queryable: false }])).toBe(true);
  expect(catalogueIndexesReady(required.slice(1))).toBe(false);
});

test.each(["creation", "validation"])("optional index %s failure warns safely and does not block required setup", async failure => {
  const { products } = await import("../lib/db.ts");
  const { ensureCatalogueIndexes } = await import("../lib/catalogue-indexes.ts");
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const providerMessage = "fixture private provider detail";
  list.mockResolvedValue(failure === "validation" ? [{ ...ready, latestDefinition: { fields: [providerMessage] } }] : []);
  createIndex.mockImplementation(async ({ name }) => {
    if (name === "semantic") throw Error(providerMessage);
    return name;
  });

  await expect(ensureCatalogueIndexes(products)).resolves.toBeUndefined();
  expect(createIndex.mock.calls.map(([index]) => index.name)).toEqual(
    failure === "creation" ? ["words", "multimodal", "multimodal_float", "semantic"] : ["words", "multimodal", "multimodal_float"],
  );
  expect(warning).toHaveBeenCalledExactlyOnceWith("Optional semantic search index setup failed; continuing with required indexes.");
});

test.each(["words", "multimodal", "multimodal_float"])("required %s creation and validation failures still reject", async name => {
  const { products } = await import("../lib/db.ts");
  const { ensureCatalogueIndexes } = await import("../lib/catalogue-indexes.ts");
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = Error("fixture required creation failure");
  list.mockResolvedValue([]);
  createIndex.mockImplementation(async index => {
    if (index.name === name) throw error;
    return index.name;
  });

  await expect(ensureCatalogueIndexes(products)).rejects.toBe(error);
  expect(createIndex).not.toHaveBeenCalledWith(expect.objectContaining({ name: "semantic" }));

  createIndex.mockClear();
  list.mockResolvedValue([{ name, latestDefinition: {} }]);
  await expect(ensureCatalogueIndexes(products)).rejects.toThrow(`Unexpected search index definition: ${name}`);
  expect(createIndex).not.toHaveBeenCalled();
  expect(warning).not.toHaveBeenCalled();
});

test("operational readiness caches both outcomes for 60 seconds and shares concurrent probes", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(0);
  const { ranking, retrieve } = await import("../lib/search.ts");
  next.mockResolvedValueOnce({ ...ready, status: "BUILDING" });
  await retrieve([slot, slot], undefined, "buyer");
  vi.setSystemTime(59_999);
  await retrieve([slot], undefined, "buyer");
  expect(listIndexes).toHaveBeenCalledExactlyOnceWith("semantic", { timeoutMS: 1000 });
  expect(aggregate.mock.calls.map(([pipeline]) => pipeline[0])).toEqual(Array(3).fill(ranking(slot, [1], true)[0]));

  vi.setSystemTime(60_000);
  await retrieve([slot], undefined, "buyer");
  vi.setSystemTime(119_999);
  await retrieve([slot], undefined, "buyer");
  expect(listIndexes).toHaveBeenCalledTimes(2);
  expect(aggregate.mock.calls[3][0][0]).toMatchObject({ $rankFusion: { input: { pipelines: {
    words: expect.any(Array), visual: expect.any(Array), semantic: [{ $vectorSearch: {
      index: "semantic", path: "description", model: "voyage-4-lite", query: { text: "graphite claw grip Mouse" },
      filter: { category: "mouse" }, limit: 40, numCandidates: 400,
    } }],
  } } } });
  expect(aggregate.mock.calls[4][0][0]).toEqual(aggregate.mock.calls[3][0][0]);

  vi.setSystemTime(120_000);
  next.mockResolvedValueOnce({ ...ready, queryable: false });
  await retrieve([slot], undefined, "buyer");
  expect(listIndexes).toHaveBeenCalledTimes(3);
  expect(aggregate.mock.calls[5][0][0]).toEqual(ranking(slot, [1], true)[0]);
});

test("semantic can fuse with words when the visual embedding is unavailable", async () => {
  const { retrieve } = await import("../lib/search.ts");
  embed.mockRejectedValue(Error("fixture visual failure"));
  aggregate.mockReturnValue(results(row("semantic")));
  expect((await retrieve([slot], undefined, "buyer")).hybrid).toBe(true);
  expect(Object.keys(aggregate.mock.calls[0][0][0].$rankFusion.input.pipelines)).toEqual(["words", "semantic"]);
  expect(aggregate).toHaveBeenCalledTimes(1);
});

test("a semantic query failure retries without it, then preserves the legacy keyword fallback", async () => {
  const { ranking, retrieve } = await import("../lib/search.ts");
  aggregate.mockReturnValueOnce({ toArray: async () => { throw Error("fixture semantic provider failure"); } })
    .mockReturnValueOnce(results()).mockReturnValueOnce(results(row("words")));
  expect((await retrieve([slot], undefined, "buyer")).hybrid).toBe(false);
  expect(aggregate.mock.calls[0][0][0].$rankFusion.input.pipelines.semantic).toBeDefined();
  expect(aggregate.mock.calls[1][0][0]).toEqual(ranking(slot, [1], true)[0]);
  expect(aggregate.mock.calls[2][0][0]).toEqual(ranking(slot)[0]);
});

test("a semantic outage preserves the Studio crop and visual branches", async () => {
  const { retrieve } = await import("../lib/search.ts");
  aggregate.mockReturnValueOnce({ toArray: async () => { throw Error("fixture semantic outage"); } })
    .mockReturnValueOnce(results(row("crop")));
  expect((await retrieve([slot], undefined, "buyer", { crops: async () => [2] })).hybrid).toBe(true);
  expect(aggregate.mock.calls.map(([pipeline]) => Object.keys(pipeline[0].$rankFusion.input.pipelines)))
    .toEqual([["words", "visual", "crop", "semantic"], ["words", "visual", "crop"]]);
});

test("metadata lookup errors do not disable legacy hybrid search", async () => {
  const { ranking, retrieve } = await import("../lib/search.ts");
  next.mockRejectedValue(Error("fixture metadata timeout"));
  expect((await retrieve([slot], undefined, "buyer")).hybrid).toBe(true);
  expect(aggregate).toHaveBeenCalledTimes(1);
  expect(aggregate.mock.calls[0][0][0]).toEqual(ranking(slot, [1], true)[0]);
});
