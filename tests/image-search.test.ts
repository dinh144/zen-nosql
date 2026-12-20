import { beforeEach, describe, expect, test, vi } from "vitest";
import { readFile } from "node:fs/promises";

const mocks = vi.hoisted(() => ({ adc: vi.fn(), embedImage: vi.fn(), aggregate: vi.fn(), find: vi.fn(), current: vi.fn() }));
vi.mock("../lib/embed.ts", () => ({ adc: mocks.adc, embedImage: mocks.embedImage }));
vi.mock("../lib/db.ts", () => ({ products: { aggregate: mocks.aggregate }, inventory: { find: mocks.find }, noVectors: { embedding: 0, embedding2: 0 } }));
vi.mock("@/lib/auth", () => ({ current: mocks.current }));
import { imageSearch, normalizeImage } from "../lib/image-search.ts";
import { searchImage } from "../app/catalogue/image-search-action.ts";

describe("image search", () => {
  beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("ZEN_CATALOGUE_QA", "1"); });
  test("validates and normalizes actual image bytes", async () => {
    const bytes = await readFile("public/item-0.webp");
    expect((await normalizeImage(new File([bytes], "item.webp", { type: "image/webp" }))).subarray(0, 2)).toEqual(Buffer.from([255, 216]));
    await expect(normalizeImage(new File([bytes], "item.png", { type: "image/png" }))).rejects.toThrow();
    await expect(normalizeImage(new File(["bad"], "bad.jpg", { type: "image/jpeg" }))).rejects.toThrow();
    const oversized = Buffer.concat([bytes, Buffer.alloc(512 * 1024 + 1)]);
    await expect(normalizeImage(new File([oversized], "large.webp", { type: "image/webp" }))).rejects.toThrow();
  });
  test("uses the category filter, buyer usage and fresh stock", async () => {
    mocks.adc.mockResolvedValue("token");
    mocks.embedImage.mockResolvedValue([1, 2]);
    mocks.aggregate.mockReturnValue({ toArray: async () => [{ _id: "P4", name: "Lamp", images: [], variants: [{ sku: "a", price: 1 }, { sku: "b", price: 2 }] }] });
    mocks.find.mockReturnValue({ toArray: async () => [{ _id: "a", available: 0 }, { _id: "b", available: 3 }] });
    const result = await imageSearch(Buffer.from("jpeg"), "buyer", "lamp");
    expect(mocks.embedImage).toHaveBeenCalledWith(expect.any(Buffer), "token", "buyer", "catalogue");
    expect(mocks.aggregate.mock.calls.at(-1)?.[0][0].$vectorSearch).toMatchObject({ index: "multimodal", filter: { category: "lamp" }, path: "embedding2" });
    expect(result[0]).toMatchObject({ sku: "b", price: 2, availability: "in-stock" });
  });
  test("rejects unauthenticated and invalid submissions", async () => {
    mocks.current.mockResolvedValueOnce(null).mockResolvedValue({ _id: "buyer" });
    expect(await searchImage({}, new FormData())).toEqual({ error: "auth" });
    const form = new FormData();
    form.set("image", new File([await readFile("public/item-0.webp")], "item.webp", { type: "image/webp" }));
    form.set("category", "__proto__");
    expect(await searchImage({}, form)).toEqual({ error: "invalid" });
    form.set("category", "");
    form.set("image", new File(["bad"], "bad.jpg", { type: "image/jpeg" }));
    expect(await searchImage({}, form)).toEqual({ error: "invalid" });
  });
  test("does no work when disabled", async () => {
    vi.stubEnv("ZEN_CATALOGUE_QA", "0");
    expect(await searchImage({}, new FormData())).toEqual({ error: "unavailable" });
    expect(mocks.current).not.toHaveBeenCalled();
    expect(mocks.embedImage).not.toHaveBeenCalled();
    expect(mocks.aggregate).not.toHaveBeenCalled();
  });
  test("handles omitted category, unavailable service and stock states", async () => {
    mocks.current.mockResolvedValue({ _id: "buyer" });
    const form = new FormData();
    form.set("image", new File([await readFile("public/item-0.webp")], "item.webp", { type: "image/webp" }));
    mocks.adc.mockRejectedValueOnce(new Error("unavailable"));
    expect(await searchImage({}, form)).toEqual({ error: "unavailable" });
    mocks.adc.mockResolvedValue("token");
    mocks.embedImage.mockResolvedValue([1, 2]);
    mocks.aggregate.mockReturnValue({ toArray: async () => [
      { _id: "zero", name: "Zero", images: [], variants: [{ sku: "a", price: 1 }] },
      { _id: "unknown", name: "Unknown", images: [], variants: [{ sku: "b", price: 2 }] },
    ] });
    mocks.find.mockReturnValue({ toArray: async () => [{ _id: "a", available: 0 }] });
    expect(await searchImage({}, form)).toMatchObject({ results: [{ availability: "out-of-stock" }, { availability: "unknown" }] });
    expect(mocks.aggregate.mock.calls.at(-1)?.[0][0].$vectorSearch).not.toHaveProperty("filter");
  });
});
