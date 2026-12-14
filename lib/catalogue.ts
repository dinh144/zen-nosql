import { products } from "./db.ts";
import { categories, type Category, type Product } from "./model.ts";

type Card = Pick<Product, "name" | "category" | "images" | "attributes" | "variants">;

export function validCategory(input: unknown): input is Category {
  return typeof input === "string" && categories.some((category) => category === input);
}

export function categoryProducts(category: Category) {
  return products.find<Card>({ category }, {
    projection: { _id: 0, name: 1, category: 1, images: 1, attributes: 1, variants: 1 },
  }).sort({ "variants.price": 1 }).limit(12);
}

export function cheapest(product: Card) {
  return product.variants.reduce((best, offer) => offer.price < best.price ? offer : best);
}
