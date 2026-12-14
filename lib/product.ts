import { products } from "./db.ts";
import type { Product, Variant } from "./model.ts";
import { productCompareInput } from "./forms/queries.ts";

export type OfferFacts = Pick<Product, "name" | "category" | "attributes"> & Variant & {
  image: string;
  shop: string | null;
  available: number | null;
  siblings: string[];
};

export function offerQuery(sku: string, peer?: string) {
  if (!productCompareInput().safeParse({ sku, with: peer }).success) return null;
  const match = { "variants.sku": { $in: peer ? [sku, peer] : [sku] } };
  return products.aggregate<OfferFacts>([
    { $match: match },
    { $limit: 2 },
    { $project: {
      name: 1, category: 1, attributes: 1, variants: 1, seller: 1,
      siblings: "$variants.sku", image: { $first: "$images" },
    } },
    { $unwind: "$variants" },
    { $match: match },
    { $limit: 2 },
    { $lookup: { from: "sellers", localField: "seller", foreignField: "_id", as: "shop" } },
    { $lookup: { from: "inventory", localField: "variants.sku", foreignField: "_id", as: "stock" } },
    { $project: {
      _id: 0, name: 1, image: 1, category: 1, attributes: 1, siblings: 1,
      sku: "$variants.sku", price: "$variants.price",
      shop: { $ifNull: [{ $first: "$shop.name" }, null] },
      available: { $ifNull: [{ $first: "$stock.available" }, null] },
    } },
  ], { maxTimeMS: 3000 });
}

export async function productOffers(sku: string, peer?: string) {
  const matches = await offerQuery(sku, peer)?.toArray();
  const first = matches?.find((offer) => offer.sku === sku);
  if (!first) return null;
  if (peer === undefined) return [first];
  const second = matches?.find((offer) => offer.sku === peer);
  return second?.category === first.category ? [first, second] : null;
}
