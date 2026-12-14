import { inventory, products, sellers } from "./db.ts";
import { categories, type Category, type Product, type Variant } from "./model.ts";

type Card = Pick<Product, "name" | "category" | "images" | "attributes" | "variants">;

export function validCategory(input: unknown): input is Category {
  return typeof input === "string" && categories.some((category) => category === input);
}

export function categoryProducts(category: Category) {
  return products.find<Card & { _id: string; seller: string }>({ category }, {
    projection: { _id: 1, seller: 1, name: 1, category: 1, images: 1, attributes: 1, variants: 1 },
  }).sort({ "variants.price": 1 }).limit(12);
}

function cheapest(variants: Variant[]) {
  return variants.reduce((best, offer) => offer.price < best.price ? offer : best);
}

export async function shopCards(category: Category) {
  const rows = await categoryProducts(category).toArray();
  const [shops, stock] = await Promise.all([
    sellers.find({ _id: { $in: rows.map((row) => row.seller) } }).toArray(),
    inventory.find({ _id: { $in: rows.flatMap((row) => row.variants.map(({ sku }) => sku)) } },
      { projection: { available: 1 } }).toArray(),
  ]);
  const names = new Map(shops.map((shop) => [shop._id, shop.name]));
  const quantities = new Map(stock.map(({ _id, available }) => [_id, available]));
  const order = { "in-stock": 0, unknown: 1, "out-of-stock": 2 };
  return rows.map(({ seller, ...card }) => {
    const available = card.variants.filter(({ sku }) => (quantities.get(sku) ?? 0) > 0);
    const availability: keyof typeof order = available.length ? "in-stock"
      : card.variants.every(({ sku }) => quantities.get(sku) === 0) ? "out-of-stock" : "unknown";
    const offer = cheapest(available.length ? available : card.variants);
    return {
      ...card, availability, offer, quantity: quantities.get(offer.sku) ?? null,
      fromPrice: available.length > 1, shop: names.get(seller),
    };
  }).sort((a, b) => order[a.availability] - order[b.availability] || a.offer.price - b.offer.price);
}
