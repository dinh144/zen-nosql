import { beforeEach, expect, test, vi } from "vitest";
import sharp from "sharp";
import type { Document } from "mongodb";
import { correct } from "../app/actions";

const { owner, save, adc, embed, embedImage, search, readFile, buyer } = vi.hoisted(() => ({
  owner: vi.fn(),
  save: vi.fn(),
  adc: vi.fn(async () => "token"),
  embed: vi.fn(async () => [1]),
  embedImage: vi.fn<typeof import("../lib/embed").embedImage>(),
  search: vi.fn<(pipeline: Document[]) => { toArray: () => Promise<Document[]> }>(
    () => ({ toArray: async () => [] }),
  ),
  readFile: vi.fn<(path: string) => Promise<Buffer>>(),
  buyer: vi.fn(() => "buyer"),
}));
vi.mock("node:fs/promises", async original => ({ ...await original<typeof import("node:fs/promises")>(), readFile }));
vi.mock("../lib/auth", () => ({ current: async () => ({ _id: buyer() }) }));
vi.mock("../lib/embed", () => ({ adc, embed, embedImage }));
vi.mock("../lib/db", async (original) => ({
  noVectors: (await original<typeof import("../lib/db")>()).noVectors,
  scenes: { findOne: owner, findOneAndUpdate: save },
  products: {
    aggregate: search,
    find: () => ({ sort: () => ({ limit: () => ({ toArray: async () => [] }) }) }),
  },
  inventory: { find: () => ({ toArray: async () => [{ _id: "fixture-lamp", available: 1 }] }) },
}));

beforeEach(() => {
  vi.resetAllMocks();
  readFile.mockRejectedValue(Error("No fixture photo"));
  embedImage.mockResolvedValue([2]);
});

test("corrections check ownership before saving or embedding", async () => {
  const id = crypto.randomUUID();
  const slot = { category: "lamp" as const, attributes: "orange", box: [0, 0, 1, 1], uncertain: false };
  owner.mockResolvedValue(null);
  expect(await correct(id, [slot])).toBeNull();
  expect(save).not.toHaveBeenCalled();
  expect(embed).not.toHaveBeenCalled();
  expect(readFile).not.toHaveBeenCalled();

  owner.mockResolvedValue({ _id: id });
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  const results = await Promise.all([correct(id, [slot]), correct(id, [slot])]);
  expect(results.every(Boolean)).toBe(true);
  expect(embed).toHaveBeenCalledWith("lamp orange", "token", "RETRIEVAL_QUERY", "buyer", "correction");
  expect(embed).toHaveBeenCalledTimes(1);
  expect(await correct(id, [slot, { ...slot, attributes: "blue" }])).toBeTruthy();
  expect(embed).toHaveBeenCalledTimes(2);
  expect(search.mock.calls.length).toBeGreaterThanOrEqual(4);
});

const cropSlot = { category: "lamp" as const, attributes: "orange", box: [0.05, 0.25, 0.75, 0.75], uncertain: false };
const fixturePhoto = (background: string) => sharp({ create: { width: 100, height: 80, channels: 3, background } }).jpeg().toBuffer();
const lampProduct = { name: "Fixture lamp", category: "lamp", images: ["/lamp.webp"], variants: [{ sku: "fixture-lamp" }] };
const fusedLamp = (branch: string) => ({ ...lampProduct, details: { details: [{ inputPipelineName: branch, rank: 1 }] } });

test("owned scenes fuse the padded JPEG crop and cache vectors by buyer, scene and box", async () => {
  const id = crypto.randomUUID();
  const otherId = crypto.randomUUID();
  const red = await fixturePhoto("red");
  const blue = await fixturePhoto("blue");
  owner.mockImplementation(async ({ _id, buyer }) => buyer === "buyer" || _id === id ? { _id } : null);
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  readFile.mockImplementation(async path => path === ".photos/" + id ? red : blue);
  search.mockImplementation(() => ({ toArray: async () => [fusedLamp("crop")] }));

  const results = await Promise.all([correct(id, [cropSlot]), correct(id, [cropSlot])]);
  for (const result of results) expect(result).toMatchObject({ hybrid: true, groups: [{ offers: [{ sku: "fixture-lamp" }] }] });
  expect(embedImage).toHaveBeenCalledExactlyOnceWith(expect.any(Buffer), "token", "buyer", "correction");
  expect(readFile).toHaveBeenCalledExactlyOnceWith(".photos/" + id);
  const [jpeg] = embedImage.mock.calls[0];
  expect(await sharp(jpeg).metadata()).toMatchObject({ format: "jpeg", width: 82, height: 48 });
  expect(search.mock.calls[0][0][0]).toMatchObject({ $rankFusion: { input: { pipelines: {
    words: [{ $search: { index: "words" } }, { $limit: 40 }],
    visual: [{ $vectorSearch: { queryVector: [1] } }],
    crop: [{ $vectorSearch: { index: "multimodal", path: "embedding2", queryVector: [2], filter: { category: "lamp" }, limit: 40 } }],
  } }, scoreDetails: true } });

  adc.mockRejectedValueOnce(Error("Credentials temporarily unavailable"));
  expect(await correct(id, [cropSlot])).toMatchObject({ hybrid: true });
  expect(search.mock.calls.at(-1)![0][0].$rankFusion.input.pipelines.crop).toBeDefined();
  await correct(id, [{ ...cropSlot, attributes: "red" }]);
  expect(embedImage).toHaveBeenCalledTimes(1);
  await correct(id, [{ ...cropSlot, box: [0.5, 0.5, 1, 1] }]);
  expect(await sharp(embedImage.mock.calls[1][0]).metadata()).toMatchObject({ width: 55, height: 44 });
  await correct(otherId, [cropSlot]);
  expect(readFile).toHaveBeenLastCalledWith(".photos/" + otherId);
  const { channels } = await sharp(embedImage.mock.calls[2][0]).stats();
  expect(channels[2].mean).toBeGreaterThan(channels[0].mean);

  buyer.mockReturnValue("other buyer");
  expect(await correct(otherId, [cropSlot])).toBeNull();
  expect(readFile).toHaveBeenCalledTimes(3);
  await correct(id, [cropSlot]);
  expect(embedImage).toHaveBeenCalledTimes(4);
  expect(embedImage).toHaveBeenLastCalledWith(expect.any(Buffer), "token", "other buyer", "correction");
});

test("non-photo identifiers cannot resolve a file even after the ownership check", async () => {
  const id = "../" + crypto.randomUUID().slice(3);
  owner.mockResolvedValue({ _id: id });
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  expect(await correct(id, [cropSlot])).toMatchObject({ scene: { _id: id } });
  expect(readFile).not.toHaveBeenCalled();
  expect(embedImage).not.toHaveBeenCalled();
});

test("missing crops, rejected embeddings and failed crop fusion keep the two-branch search", async () => {
  const id = crypto.randomUUID();
  owner.mockResolvedValue({ _id: id });
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  search.mockImplementation(pipeline => ({ toArray: async () => {
    if (pipeline[0].$rankFusion.input.pipelines.crop) throw Error("Crop fusion unavailable");
    return [fusedLamp("visual")];
  } }));

  expect(await correct(id, [cropSlot])).toMatchObject({ hybrid: true });
  expect(embedImage).not.toHaveBeenCalled();
  readFile.mockResolvedValue(await fixturePhoto("red"));
  embedImage.mockRejectedValueOnce(Error("Image embedding unavailable"));
  expect(await correct(id, [cropSlot])).toMatchObject({ hybrid: true });
  expect(await correct(id, [cropSlot])).toMatchObject({ hybrid: true });
  expect(embedImage).toHaveBeenCalledTimes(2);
  expect(search.mock.calls.map(([pipeline]) => Object.keys(pipeline[0].$rankFusion.input.pipelines))).toEqual([
    ["words", "visual"], ["words", "visual"], ["words", "visual", "crop"], ["words", "visual"],
  ]);
});

test("a crop can still match when text embedding fails", async () => {
  const id = crypto.randomUUID();
  owner.mockResolvedValue({ _id: id });
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  readFile.mockResolvedValue(await fixturePhoto("red"));
  embed.mockRejectedValueOnce(Error("Text embedding unavailable"));
  search.mockImplementation(() => ({ toArray: async () => [fusedLamp("crop")] }));
  expect(await correct(id, [cropSlot])).toMatchObject({ hybrid: true });
  expect(Object.keys(search.mock.calls[0][0][0].$rankFusion.input.pipelines)).toEqual(["words", "crop"]);
});

test("removing a slot crops the retained boxes and reads the photo once", async () => {
  const id = crypto.randomUUID();
  const other = { ...cropSlot, box: [0.5, 0.5, 1, 1] };
  const removed = { ...cropSlot, box: [0, 0, 1, 1] };
  owner.mockResolvedValue({ _id: id });
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  readFile.mockResolvedValue(await fixturePhoto("red"));
  search.mockImplementation(() => ({ toArray: async () => [fusedLamp("crop")] }));

  expect(await correct(id, [removed, other, cropSlot], 0)).toMatchObject({ hybrid: true, scene: { slots: [other, cropSlot] } });
  expect(readFile).toHaveBeenCalledExactlyOnceWith(".photos/" + id);
  const dimensions = await Promise.all(embedImage.mock.calls.map(async ([jpeg]) => (await sharp(jpeg).metadata()).width));
  expect(dimensions.sort()).toEqual([55, 82]);
});

test("correction falls back to keywords and keeps saved labels when both searches fail", async () => {
  const id = crypto.randomUUID();
  const slot = { category: "lamp" as const, attributes: "warm white", box: [0, 0, 1, 1], uncertain: false };
  owner.mockResolvedValue({ _id: id });
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  search.mockImplementationOnce(() => ({ toArray: async () => { throw Error("Vector index unavailable"); } }))
    .mockImplementationOnce(() => ({ toArray: async () => [] }));
  expect(await correct(id, [slot])).toMatchObject({ scene: { slots: [slot] }, hybrid: false });
  search.mockImplementationOnce(() => ({ toArray: async () => { throw Error("SearchNotEnabled"); } }))
    .mockImplementationOnce(() => ({ toArray: async () => { throw Error("SearchNotEnabled"); } }));
  expect(await correct(id, [slot])).toEqual({ searchUnavailable: true });
  expect(save).toHaveBeenLastCalledWith({ _id: id, buyer: "buyer" }, { $set: { slots: [slot] } }, { returnDocument: "after" });
});

test("removal validates the index, rematches only retained slots and clears the last label without search", async () => {
  const id = crypto.randomUUID();
  const lamp = { category: "lamp" as const, attributes: "orange", box: [0, 0, 1, 1], uncertain: false };
  const dock = { ...lamp, category: "stand" as const, attributes: "phone dock" };
  owner.mockResolvedValue({ _id: id });
  save.mockClear().mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  embed.mockClear();
  for (const index of [-1, 0.5, 2]) expect(await correct(id, [lamp, dock], index)).toBeNull();
  owner.mockResolvedValueOnce(null);
  expect(await correct(id, [lamp, dock], 1)).toBeNull();
  expect(save).not.toHaveBeenCalled();
  expect(embed).not.toHaveBeenCalled();
  expect(await correct(id, [lamp, dock], 1)).toMatchObject({ scene: { slots: [lamp] }, groups: [{ category: "lamp" }] });
  expect(save).toHaveBeenLastCalledWith({ _id: id, buyer: "buyer", slots: { $size: 2 } },
    { $set: { slots: [lamp] } }, { returnDocument: "after" });
  expect(await correct(id, [lamp], 0)).toMatchObject({ scene: { slots: [] }, groups: [] });
  expect(embed).toHaveBeenCalledTimes(1);
  search.mockImplementationOnce(() => ({ toArray: async () => { throw Error("SearchNotEnabled"); } }))
    .mockImplementationOnce(() => ({ toArray: async () => { throw Error("SearchNotEnabled"); } }));
  expect(await correct(id, [lamp, dock], 1)).toBeNull();
  expect(save).toHaveBeenCalledTimes(2);
});
