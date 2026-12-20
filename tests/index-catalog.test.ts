import { beforeEach, expect, test, vi } from "vitest";
import { EmbeddingHttpError } from "../lib/embed.ts";
import { checkCatalogueSearch, indexCatalogue } from "../lib/catalogue-embeddings.ts";
import { catalogueIndexes, catalogueIndexesReady } from "../lib/catalogue-indexes.ts";
import { example } from "../lib/search.ts";

const { adc, embedImage, find, findOne, aggregate, updateMany, list, drop, count } = vi.hoisted(() => ({
  adc: vi.fn<() => Promise<string>>(), embedImage: vi.fn<typeof import("../lib/embed.ts").embedImage>(),
  find: vi.fn(), findOne: vi.fn(), aggregate: vi.fn(), updateMany: vi.fn(), list: vi.fn(), drop: vi.fn(), count: vi.fn(),
}));

vi.mock("../lib/db.ts", () => ({
  client: { close: vi.fn() },
  products: { find, findOne, aggregate, updateMany, countDocuments: count, listSearchIndexes: () => ({ toArray: list }), dropSearchIndex: drop },
  inventory: { find: () => ({ toArray: async () => [] }) },
  noVectors: { embedding: 0, embedding2: 0 },
}));
vi.mock("../lib/embed.ts", async (original) => ({
  EmbeddingHttpError: (await original<typeof import("../lib/embed.ts")>()).EmbeddingHttpError, adc, embedImage,
}));

const image = "/item-0.webp";
const vector = Array<number>(768).fill(0.1);
const missing = { embedding2: { $exists: false } };
const replacements = () => catalogueIndexes.map(({ name, type, definition }) => ({
  name, type: type ?? "search", latestDefinition: structuredClone(definition), queryable: true, status: "READY",
}));
const legacy = { name: "visual", queryable: true, status: "READY" };
const hybrid = [{ category: "mouse", details: { details: [
  { inputPipelineName: "words", rank: 1 }, { inputPipelineName: "visual", rank: 1 },
] } }];

beforeEach(() => {
  vi.resetAllMocks();
  adc.mockResolvedValue("token");
  embedImage.mockResolvedValue(vector);
  list.mockResolvedValue([...replacements(), legacy]);
  findOne.mockResolvedValue({ embedding2: vector });
  aggregate.mockReturnValueOnce({ toArray: async () => hybrid })
    .mockReturnValueOnce({ toArray: async () => [{ category: "mouse" }] });
  count.mockResolvedValueOnce(0).mockResolvedValue(3);
});

test("backfill embeds each image-description pair and guards against stale writes", async () => {
  find.mockReturnValue([
    { _id: "P12", description: "old", images: [image] },
    { _id: "P13", description: "old", images: [image] },
    { _id: "P14", description: "old", images: ["/item-1.webp"] },
  ]);
  expect(await indexCatalogue()).toEqual({ pairs: 2, products: 3 });
  expect(find).toHaveBeenCalledWith(missing, { projection: { description: 1, images: 1 } });
  expect(embedImage).toHaveBeenCalledTimes(2);
  for (const [jpeg, token, buyer, operation, text] of embedImage.mock.calls) {
    expect([...jpeg.subarray(0, 3)]).toEqual([255, 216, 255]);
    expect([token, buyer, operation, text]).toEqual(["token", "system:index", "index", "old"]);
  }
  expect(updateMany).toHaveBeenCalledWith({ _id: { $in: ["P12", "P13"] },
    description: "old", "images.0": image, ...missing }, { $set: { embedding2: vector } });
  expect(updateMany).toHaveBeenCalledWith({ _id: { $in: ["P14"] },
    description: "old", "images.0": "/item-1.webp", ...missing }, { $set: { embedding2: vector } });
  expect(drop).not.toHaveBeenCalled();
});

test("backfill shares a token refresh and retries throttling and provider 5xx", async () => {
  find.mockReturnValue(["first", "second"].map(text => ({ _id: text, description: text, images: [image] })));
  adc.mockResolvedValueOnce("expired").mockResolvedValueOnce("fresh");
  let attempts = 0;
  embedImage.mockImplementation(async (_jpeg, token, _buyer, operation, text) => {
    if (token === "expired") throw new EmbeddingHttpError(401, operation);
    if (text === "first" && ++attempts <= 2) throw new EmbeddingHttpError(attempts === 1 ? 429 : 503, operation);
    return vector;
  });
  await indexCatalogue();
  expect(adc).toHaveBeenCalledTimes(2);
  expect(embedImage).toHaveBeenCalledTimes(6);
  expect(updateMany).toHaveBeenCalledTimes(2);
});

test("backfill runs at most six requests at once and leaves failed pairs for a rerun", async () => {
  find.mockReturnValue(Array.from({ length: 7 }, (_, index) => ({
    _id: String(index), description: String(index), images: [image],
  })));
  const firstBatch = Promise.withResolvers<void>();
  const done = Promise.withResolvers<void>();
  embedImage.mockImplementation(async (_jpeg, _token, _buyer, operation, text) => {
    if (embedImage.mock.calls.length === 6) firstBatch.resolve();
    await done.promise;
    if (text === "0") throw new EmbeddingHttpError(403, operation);
    return vector;
  });
  const result = indexCatalogue();
  await firstBatch.promise;
  expect(embedImage).toHaveBeenCalledTimes(6);
  done.resolve();
  await expect(result).rejects.toThrow("403");
  expect(updateMany).toHaveBeenCalledTimes(5);
  expect(drop).not.toHaveBeenCalled();
});

test("backfill stops instead of cutting over while products still lack vectors", async () => {
  find.mockReturnValue([]);
  count.mockReset().mockResolvedValue(1);
  await expect(indexCatalogue()).rejects.toThrow("rerun the backfill");
  expect(adc).not.toHaveBeenCalled();
  expect(drop).not.toHaveBeenCalled();
});

test("backfill waits for both replacements even without a legacy index", async () => {
  find.mockReturnValue([]);
  const ready = replacements();
  list.mockResolvedValue(ready).mockResolvedValueOnce(ready).mockResolvedValueOnce(ready.map(index =>
    index.name === "multimodal_float" ? { ...index, status: "BUILDING" } : index));
  expect(await indexCatalogue()).toEqual({ pairs: 0, products: 3 });
  expect(list).toHaveBeenCalledTimes(3);
  expect(drop).not.toHaveBeenCalled();
});

test("exact vector metadata can omit type but still requires READY and queryable", () => {
  const indexes = replacements().map(({ type, ...index }) => type === "vectorSearch" ? index : { ...index, type });
  expect(catalogueIndexesReady(indexes)).toBe(true);
  expect(catalogueIndexesReady(indexes.map(index =>
    index.name === "multimodal" ? { ...index, status: "BUILDING" } : index))).toBe(false);
  expect(catalogueIndexesReady(indexes.map(index =>
    index.name === "multimodal_float" ? { ...index, queryable: false } : index))).toBe(false);
});

test("an explicit wrong type is rejected even with an exact READY vector definition", () => {
  const indexes = replacements().map(index => index.name === "multimodal" ? { ...index, type: "search" } : index);
  expect(() => catalogueIndexesReady(indexes)).toThrow("Unexpected search index definition: multimodal");
});

test.each([{ path: "embedding" }, { numDimensions: 256 }, { quantization: "none" }])(
  "backfill and retirement reject a READY vector index with incorrect properties %j", async patch => {
    const indexes = replacements().map(({ type, ...index }) => {
      if (index.name !== "multimodal") return { ...index, type };
      Object.assign(index.latestDefinition.fields[0], patch);
      return index;
    });
    list.mockResolvedValue([...indexes, legacy]);
    await expect(indexCatalogue()).rejects.toThrow("Unexpected search index definition: multimodal");
    await expect(checkCatalogueSearch(true)).rejects.toThrow("Unexpected search index definition: multimodal");
    expect(adc).not.toHaveBeenCalled();
    expect(aggregate).not.toHaveBeenCalled();
    expect(drop).not.toHaveBeenCalled();
  },
);

test("default deploy probe proves both searches without retiring the legacy index", async () => {
  await expect(checkCatalogueSearch()).resolves.toMatchObject({ results: 1, retired: false });
  expect(drop).not.toHaveBeenCalled();
});

test("explicit retirement requires hybrid branches, filtered exact search and complete backfill", async () => {
  drop.mockImplementation(async () => {
    expect(aggregate).toHaveBeenCalledTimes(2);
    expect(count).toHaveBeenCalledWith(missing);
  });
  await expect(checkCatalogueSearch(true)).resolves.toMatchObject({ results: 1, retired: true });
  expect(aggregate.mock.calls[0][0][0].$rankFusion.input.pipelines.visual[0].$vectorSearch)
    .toMatchObject({ index: "multimodal", path: "embedding2", filter: { category: "mouse" } });
  expect(aggregate.mock.calls[1][0][0].$vectorSearch)
    .toMatchObject({ index: "multimodal_float", path: "embedding2", exact: true, filter: { category: "mouse" } });
  expect(drop).toHaveBeenCalledExactlyOnceWith("visual");
});

test("retirement leaves the legacy index intact when the READY float index returns no matches", async () => {
  aggregate.mockReset().mockReturnValueOnce({ toArray: async () => hybrid })
    .mockReturnValueOnce({ toArray: async () => [] });
  await expect(checkCatalogueSearch(true)).rejects.toThrow("Exact vector search returned invalid mouse results");
  expect(drop).not.toHaveBeenCalled();
});

test("retirement leaves the legacy index intact when the hybrid probe has no vector results", async () => {
  aggregate.mockReset().mockReturnValueOnce({ toArray: async () => [
    { category: "mouse", details: { details: [{ inputPipelineName: "words", rank: 1 }] } },
  ] });
  await expect(checkCatalogueSearch(true)).rejects.toThrow("Search fusion is missing results from visual");
  expect(drop).not.toHaveBeenCalled();
});

test("retirement leaves the legacy index intact if products still lack embeddings", async () => {
  count.mockReset().mockResolvedValue(1);
  await expect(checkCatalogueSearch(true)).rejects.toThrow("Products still lack embeddings");
  expect(drop).not.toHaveBeenCalled();
});

test("Studio's example reads exclude both vectors", async () => {
  findOne.mockResolvedValue(null);
  find.mockReturnValue({ sort: () => ({ toArray: async () => [] }) });
  await expect(example("G0")).resolves.toHaveLength(4);
  const options = { projection: { embedding: 0, embedding2: 0 } };
  expect(findOne).toHaveBeenCalledWith(expect.objectContaining({ "variants.sku": "G0" }), options);
  expect(find).toHaveBeenCalledWith({ _id: { $in: Array.from({ length: 12 }, (_, index) => "P" + index) } }, options);
});
