import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Document } from "mongodb";
import type { Slot } from "../lib/model.ts";

const { aggregate, createIndex, listIndexes, list, next, embed } = vi.hoisted(() => ({
  aggregate: vi.fn<(pipeline: Document[]) => { toArray(): Promise<Document[]> }>(),
  createIndex: vi.fn(), listIndexes: vi.fn(), list: vi.fn(), next: vi.fn(), embed: vi.fn(),
}));

vi.mock("../lib/db.ts", () => ({
  products: {
    aggregate, listSearchIndexes: listIndexes, createSearchIndex: createIndex,
    find: () => ({ sort: () => ({ limit: () => ({ toArray: async () => [] }) }) }),
  },
  inventory: { find: () => ({ toArray: async () => [] }) },
  noVectors: { embedding: 0, embedding2: 0 },
}));
vi.mock("../lib/embed.ts", () => ({ adc: async () => "fixture", embed }));

const slot: Slot = { category: "mouse", attributes: "graphite claw grip", box: [0, 0, 1, 1], uncertain: false };
const row = (name: string) => ({ ...slot, images: [], variants: [], details: { details: [{ inputPipelineName: name, rank: 1 }] } });
const results = (...rows: Document[]) => ({ toArray: async () => rows });
const ready = { name: "semantic", status: "READY", queryable: true };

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
