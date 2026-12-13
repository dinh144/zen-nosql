import { expect, test, vi } from "vitest";
import { swapOffer } from "../lib/set-edits";
import type { Offer } from "../lib/match";

const { findProducts, findStock } = vi.hoisted(() => ({
  findProducts: vi.fn(),
  findStock: vi.fn(),
}));
vi.mock("../lib/db", () => ({
  products: { find: findProducts },
  inventory: { find: findStock },
}));
import { editSetInline } from "../app/set-actions";

const offer = (sku: string, price: number, available = 1): Offer => ({
  sku, price, available, category: "lamp", seller: "seller", image: "/lamp.webp",
  qty: 1, score: 1, name: "Lamp",
});

test("swaps only the chosen item, rechecks duplicates, and reports no fit", () => {
  const items = [offer("fixed", 20), offer("chosen", 30)];
  const candidates = [offer("fixed", 20), offer("out", 5, 0), offer("other", 25)];
  expect(swapOffer(items, candidates, 1, true, 45)).toEqual([items[0], candidates[2]]);
  expect(swapOffer(items, candidates, 1, true, 44)).toBeNull();
});

test("off switch and pin protection avoid querying, and returned facts come from MongoDB", async () => {
  const input = { budget: 1000000, selected: ["chosen"], candidates: ["real", "invented"], pinned: [false], slot: 0, mode: "cheaper" as const };
  try {
    vi.stubEnv("ZEN_INLINE_EDITS", "0");
    expect(await editSetInline(input)).toBeNull();
    vi.stubEnv("ZEN_INLINE_EDITS", "1");
    expect(await editSetInline({ ...input, pinned: [true] })).toBeNull();
    expect(findProducts).not.toHaveBeenCalled();

    const evidence = [offer("chosen", 500000), offer("real", 300000)];
    findProducts.mockReturnValue({ toArray: async () => evidence.map(({ sku, price, ...item }) => ({
      ...item, images: [item.image], variants: [{ sku, price }],
    })) });
    findStock.mockReturnValue({ toArray: async () => evidence.map(({ sku, available }) => ({ _id: sku, available })) });
    const response = await editSetInline(input);
    expect(response?.next.map(({ sku, price }) => ({ sku, price }))).toEqual([{ sku: "real", price: 300000 }]);
    expect(JSON.stringify(response)).not.toContain("invented");
    expect(await editSetInline({ ...input, candidates: ["invented"] })).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});
