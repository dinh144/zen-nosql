import { access } from "node:fs/promises";
import { expect, test } from "vitest";
import { portrait, portraitUpdate } from "../lib/portraits";
import { swapOffer } from "../lib/set-edits";
import type { Offer } from "../lib/match";
import type { Product } from "../lib/model";

test("portrait migration matches exact seed facts and stops matching after one run", async () => {
  const product: Product = {
    _id: "P20", category: "lamp", seller: "U1", name: "Lamp", description: "Test",
    attributes: { finish: "Cam đất Tangerine", shade: "cone" }, images: ["/item-0.webp"],
    variants: [{ sku: "G20", price: 100000 }, { sku: "G20-L", price: 150000 }],
  };
  const expected = "/portraits/v1/lamp-tangerine-cone.webp";
  const patch = portraitUpdate(product);
  expect(patch).toEqual({
    filter: { _id: "P20", category: "lamp", images: ["/item-0.webp"],
      "attributes.finish": "Cam đất Tangerine", "attributes.shade": "cone" },
    update: { $set: { images: [expected] } },
  });
  expect(portraitUpdate({ ...product, _id: "P0" })).toBeNull();
  expect(portraitUpdate({ ...product, images: ["/seller.webp"] })).toBeNull();
  expect(portraitUpdate({ ...product, images: [expected] })).toBeNull();
  expect(portrait({ ...product, attributes: { ...product.attributes, shade: "unknown" } })).toBeUndefined();
  await access("public" + expected);
});

test("replace prefers a different appearance while cheaper can keep the same look", () => {
  const current: Offer = { sku: "A", price: 300, qty: 1, available: 2, score: 100,
    category: "lamp", name: "Lamp", seller: "U1", image: "/item-0.webp",
    evidence: { finish: "Cam đất Tangerine", featureValue: "cone" } };
  const same = { ...current, sku: "B", price: 200, image: portrait({ category: "lamp",
    attributes: { finish: "Cam đất Tangerine", shade: "cone" } })! };
  const different = { ...current, sku: "C", price: 400, score: 80, image: "/item-4.webp",
    evidence: { finish: "Vàng bơ Butter yellow", featureValue: "cone" } };
  expect(swapOffer([current], [same, different], 0, false, 500)?.[0].sku).toBe("C");
  expect(swapOffer([current], [same, different], 0, true, 500)?.[0].sku).toBe("B");
});
