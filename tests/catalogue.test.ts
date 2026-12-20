import { afterAll, expect, test, vi } from "vitest";
import * as database from "../lib/db.ts";
import type { Product } from "../lib/model.ts";
import { categoryProducts, shopCards, validCategory } from "../lib/catalogue.ts";

afterAll(() => database.client.close());

test("category browse is public, bounded and uses the category-price index", async () => {
  for (const bad of ["__proto__", ["lamp"], null, { $ne: "" }]) expect(validCategory(bad)).toBe(false);
  // Other tests insert cheap lamps without sellers. Only the seed owns P<number> IDs.
  const seeded = await database.db.createCollection<Product>(`catalogue_${crypto.randomUUID()}`, {
    viewOn: database.products.collectionName,
    pipeline: [{ $match: { _id: /^P[0-9]+$/ } }],
  });
  let cards;
  try {
    using products = vi.spyOn(database, "products", "get").mockReturnValue(seeded);
    cards = await shopCards("lamp");
  } finally {
    await seeded.drop();
  }
  expect(cards.every((card) => !!card.shop)).toBe(true);
  expect(cards).toHaveLength(12);
  expect(cards.every((card) => card.category === "lamp" && !("embedding" in card) && !("embedding2" in card) && !("seller" in card))).toBe(true);
  const order = { "in-stock": 0, unknown: 1, "out-of-stock": 2 };
  expect(cards).toEqual(cards.toSorted((a, b) =>
    order[a.availability] - order[b.availability] || a.offer.price - b.offer.price));
  const { queryPlanner, executionStats } = await categoryProducts("lamp").explain("executionStats");
  expect(JSON.stringify(queryPlanner.winningPlan)).toContain("category_1_variants.price_1");
  expect(executionStats.totalDocsExamined).toBe(12);
});

test("localization preserves unknown finishes and translates recorded ones", async () => {
  const { attribute, priceFormatter } = await import("../app/catalogue/display.ts");
  expect(priceFormatter(true)(1250000)).toBe("1,250,000\u00a0₫");
  expect(priceFormatter(false)(1250000)).toBe("1.250.000\u00a0₫");
  expect(attribute("en", "finish", "Gỗ oak")).toBe("Oak");
  expect(attribute("vi", "finish", "Gỗ óc chó Walnut")).toBe("Gỗ óc chó");
  expect(attribute("en", "finish", "Bạc hà Mint")).toBe("Mint");
  expect(attribute("en", "finish", "Gỗ lim")).toBe("Gỗ lim");
});
