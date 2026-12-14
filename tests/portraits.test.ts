import { access } from "node:fs/promises";
import { expect, test } from "vitest";
import { portrait, portraitUpdate } from "../lib/portraits";
import { swapOffer } from "../lib/set-edits";
import type { Offer } from "../lib/match";
import { features, type Product } from "../lib/model";

test("portrait migration matches exact seed facts and stops matching after one run", async () => {
  const product: Product = {
    _id: "P20", category: "lamp", seller: "U1", name: "Lamp", description: "Test",
    attributes: { finish: "Cam đất Tangerine", shade: "cone" }, images: ["/item-0.webp"],
    variants: [{ sku: "G20", price: 100000 }, { sku: "G20-L", price: 150000 }],
  };
  const expected = "/portraits/v1/lamp-tangerine-cone.webp";
  const patch = portraitUpdate(product);
  expect(patch).toEqual({
    filter: { _id: "P20", category: "lamp", images: ["/item-0.webp"], "variants.sku": "G20",
      "attributes.finish": "Cam đất Tangerine", "attributes.shade": "cone" },
    update: { $set: { images: [expected] } },
  });
  expect(portraitUpdate({ ...product, _id: "P0" })).toBeNull();
  expect(portraitUpdate({ ...product, _id: "P0", variants: [{ sku: "G0", price: 100000 }] })?.update)
    .toEqual({ $set: { images: [expected] } });
  expect(portraitUpdate({ ...product, images: ["/seller.webp"] })).toBeNull();
  expect(portraitUpdate({ ...product, images: [expected] })).toBeNull();
  expect(portrait({ ...product, attributes: { ...product.attributes, shade: "unknown" } })).toBeUndefined();
  await access("public" + expected);
});

test("each observed generic seed appearance maps to an asset and guards the old image", async () => {
  const combinations = {
    mouse: ["palm", "claw"],
    chair: ["mesh", "high"],
    desk: ["70 cm", "80 cm"],
    shelf: ["2", "3"],
    plant: ["fern", "pothos"],
    mat: ["felt", "linen"],
  } as const;
  const paths = new Set<string>();
  for (const [category, pair] of Object.entries(combinations) as [keyof typeof combinations, readonly [string, string]][]) {
    const feature = features[category];
    for (const [finish, slug, shape] of [
      ["Kem ngà ivory", "ivory", pair[0]], ["Bạc silver", "silver", pair[0]], ["Gỗ oak", "oak", pair[0]],
      ["Xanh rêu moss", "moss", pair[1]], ["Than graphite", "graphite", pair[1]], ["Cam orange", "orange", pair[1]],
    ]) {
      const product: Product = {
        _id: "P14", category, seller: "U1", name: "Product", description: "Seed example",
        attributes: { finish, [feature]: shape }, images: [`/category-${category}.webp`],
        variants: [{ sku: "G14", price: 100000 }],
      };
      const image = `/portraits/v1/${category}-${slug}-${shape.replaceAll(" ", "-")}.webp`;
      expect(portrait(product)).toBe(image);
      const patch = portraitUpdate(product);
      expect(patch).toEqual({
        filter: { _id: product._id, category, images: product.images, "variants.sku": "G14",
          "attributes.finish": finish, ["attributes." + feature]: shape },
        update: { $set: { images: [image] } },
      });
      expect(portraitUpdate({ ...product, images: [image] })).toBeNull();
      expect(portraitUpdate({ ...product, images: ["/seller.webp"] })).toBeNull();
      expect(portrait({ ...product, attributes: { finish, [feature]: shape === pair[0] ? pair[1] : pair[0] } })).toBeUndefined();
      paths.add(image);
    }
  }
  expect(paths.size).toBe(36);
  await Promise.all([...paths].map(path => access("public" + path)));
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
