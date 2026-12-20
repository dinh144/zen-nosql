import sharp from "sharp";
import { adc, embedImage } from "./embed.ts";
import { inventory, noVectors, products } from "./db.ts";
import type { Category, Product } from "./model.ts";

export const imageLimit = 512 * 1024;

export async function normalizeImage(file: File) {
  if (!file.size || file.size > imageLimit || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error("Invalid image");
  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 20_000_000, failOn: "error" });
  const metadata = await image.metadata();
  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format) || `image/${metadata.format}` !== file.type || (metadata.pages ?? 1) !== 1) throw Error("Invalid image");
  return image.rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).jpeg().toBuffer();
}

export async function imageSearch(jpeg: Buffer, buyer: string, category?: Category) {
  const vector = await embedImage(jpeg, await adc(), buyer, "catalogue");
  const rows = await products.aggregate<Product>([
    { $vectorSearch: { index: "multimodal", path: "embedding2", queryVector: vector, numCandidates: 120, limit: 12, ...(category && { filter: { category } }) } },
    { $project: noVectors },
  ], { maxTimeMS: 6000 }).toArray();
  const stock = await inventory.find({ _id: { $in: rows.flatMap(row => row.variants.map(variant => variant.sku)) } }, { projection: { available: 1 } }).toArray();
  const quantities = new Map(stock.map(item => [item._id, item.available]));
  return rows.map(row => {
    const available = row.variants.filter(variant => (quantities.get(variant.sku) ?? 0) > 0);
    const offer = (available.length ? available : row.variants).reduce((best, variant) => variant.price < best.price ? variant : best);
    return { id: row._id, name: row.name, image: row.images[0], sku: offer.sku, price: offer.price,
      availability: available.length ? "in-stock" : row.variants.every(variant => quantities.get(variant.sku) === 0) ? "out-of-stock" : "unknown" };
  });
}
