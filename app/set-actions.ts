"use server";

import { inventory, products } from "../lib/db";
import type { Offer } from "../lib/match";
import { swapOffer } from "../lib/set-edits";

type EditInput = {
  budget: number;
  selected: string[];
  pinned: boolean[];
  candidates: string[];
  slot: number;
  mode: "cheaper" | "replace";
};

function skus(value: unknown, max: number): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= max &&
    value.every((sku) => typeof sku === "string" && sku.length > 0 && sku.length <= 80);
}

async function catalogueOffers(skus: string[]) {
  const [rows, stock] = await Promise.all([
    products.find({ "variants.sku": { $in: skus } }, { projection: { embedding: 0 } }).toArray(),
    inventory.find({ _id: { $in: skus } }).toArray(),
  ]);
  const counts = new Map(stock.map(({ _id, available }) => [_id, available]));
  const offers = new Map<string, Offer>();
  for (const product of rows) {
    for (const variant of product.variants) {
      if (!counts.has(variant.sku)) continue;
      offers.set(variant.sku, {
        ...variant,
        qty: 1,
        name: product.name,
        seller: product.seller,
        category: product.category,
        image: product.images[0],
        available: counts.get(variant.sku)!,
        score: 0,
      });
    }
  }
  return offers;
}

export async function editSetInline(input: EditInput) {
  if (process.env.ZEN_INLINE_EDITS !== "1" || !input ||
      !Number.isSafeInteger(input.budget) || input.budget < 1000000 || input.budget > 12000000 ||
      !skus(input.selected, 8) || !skus(input.candidates, 8) ||
      !Array.isArray(input.pinned) || input.pinned.length !== input.selected.length ||
      !input.pinned.every((value) => typeof value === "boolean") ||
      !Number.isInteger(input.slot) || input.slot < 0 || input.slot >= input.selected.length ||
      input.pinned[input.slot] || (input.mode !== "cheaper" && input.mode !== "replace")) return null;

  const evidence = await catalogueOffers([...input.selected, ...input.candidates]);
  const items = input.selected.map((sku) => evidence.get(sku));
  if (!items.every((offer) => offer !== undefined)) return null;
  const alternatives = input.candidates.flatMap((sku, index) => {
    const offer = evidence.get(sku);
    return offer ? [{ ...offer, score: -index }] : [];
  });
  const next = swapOffer(items, alternatives, input.slot, input.mode === "cheaper", input.budget);
  return next ? { previous: items, next } : null;
}
