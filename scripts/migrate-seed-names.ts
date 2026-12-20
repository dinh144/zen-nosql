import { isDeepStrictEqual } from "node:util";
import { client, products, sellers, noVectors } from "../lib/db.ts";
import { loadCatalogueJpeg } from "../lib/catalogue-embeddings.ts";
import { adc, embedImage, estimateImageEmbeddingUSD } from "../lib/embed.ts";
import { categories, features, labels, type Product } from "../lib/model.ts";
import { seedCatalog, shops } from "../lib/seed-catalog.ts";

const oldNames = [
  ["Nắng Xiên", "Mây Lụa", "Góc Sáng", "Đốm Hổ Phách"],
  ["Gác Gỗ", "Lưng Đồi", "Mặt Thềm", "Sớm Mai"],
  ["Vòm Mây", "Tiếng Mưa", "Bên Hiên", "Nhịp Êm"],
  ["Hạt Mưa", "Trầm Lam", "Gõ Mộc", "Phím Nắng"],
  ["Giọt Than", "Lướt Êm", "Gió Nhẹ", "Vệt Lam"],
  ["Tựa Mây", "Lưng Êm", "Hiên Gió", "Dáng Lặng"],
  ["Bàn Thềm", "Hiên Mộc", "Góc Nắng", "Mặt Gỗ"],
  ["Bậc Mộc", "Kệ Hiên", "Thềm Sáng", "Giá Nâu"],
  ["Lá Non", "Mầm Xanh", "Dương Xỉ", "Lá Bên Cửa"],
  ["Lót Sương", "Mặt Nỉ", "Thảm Mây", "Nền Dịu"],
];

// Accept only the exact pre-rename, name-only migration, or old fresh-seed pair.
export function nameChange(row: Product, target: Product, shop: string | undefined) {
  const { _id, seller, category, attributes, variants, name, description } = row;
  const i = Number(_id.slice(1));
  if (!shop || !Number.isInteger(i) || i < 0 || i >= 5000 || _id !== "P" + i || _id !== target._id ||
      seller !== target.seller || shop !== shops[Number(seller.slice(1)) - 1] || category !== target.category ||
      !isDeepStrictEqual(attributes, target.attributes) || !isDeepStrictEqual(variants, target.variants)) return null;
  const tier = Math.floor(i / 10);
  const original = i < 12 ? target.name : shops[tier % 20] + " " + String(i).padStart(4, "0");
  const renamed = i < 12 ? target.name : oldNames[categories.indexOf(category)][tier % 4];
  const ending = ["dành cho góc nhỏ", "phối cùng tông sáng", "cho bàn làm việc tại nhà", "điểm nhấn tối giản"][tier % 4];
  const oldDescription = (title: string) =>
    [...labels[category], title, "·", attributes.finish, "·", attributes[features[category]], "·", ending].join(" ");
  if ((name !== original && name !== renamed) ||
      (description !== oldDescription(original) && !(name === renamed && description === oldDescription(renamed)))) return null;
  return {
    filter: { _id, seller, category, attributes, variants, name, description, "images.0": row.images[0] },
    name: target.name, description: target.description, image: row.images[0],
  };
}

export async function migrate(args: string[]) {
  const apply = args.length === 1 && args[0] === "--apply";
  if (args.length && !apply) throw Error("Usage: node --env-file=.env scripts/migrate-seed-names.ts [--apply]");
  const { catalog } = seedCatalog();
  const names = new Map((await sellers.find({ _id: { $in: shops.map((_, i) => "U" + (i + 1)) } })
    .toArray()).map(shop => [shop._id, shop.name]));
  const rows = await products.find({ _id: { $in: catalog.map(p => p._id) } }, { projection: noVectors })
    .sort({ _id: 1 }).toArray();
  const changes = [];
  let current = 0;
  for (const row of rows) {
    const target = catalog[Number(row._id.slice(1))];
    if (row.name === target.name && row.description === target.description) current++;
    const change = nameChange(row, target, names.get(row.seller));
    if (change) changes.push(change);
  }
  const pairs = new Map(changes.map(({ image, description }) => [JSON.stringify([image, description]), { image, description }]));
  const cost = estimateImageEmbeddingUSD([...pairs.values()].map(({ description }) => description));
  console.log(apply ? "Apply" : "Dry run", { scanned: rows.length, missing: catalog.length - rows.length,
    current, protected: rows.length - changes.length - current, changes: changes.length,
    embeddings: pairs.size, estimatedUSD: cost.toFixed(8) });
  const examples = new Set<(typeof changes)[number]>();
  for (const category of categories) {
    const first = changes.find(c => c.filter.category === category && c.filter.name !== c.name);
    if (first) examples.add(first);
  }
  for (const change of changes) {
    if (examples.size === 10) break;
    examples.add(change);
  }
  for (const { filter, name, description } of examples) {
    console.log(filter._id, JSON.stringify([filter.name, filter.description]), "→", JSON.stringify([name, description]));
  }
  if (!apply || !changes.length) return;
  if (cost > 1) throw Error("Embedding estimate exceeds $1");

  const jpegs = new Map<string, Buffer>();
  for (const image of new Set(changes.map(change => change.image))) jpegs.set(image, await loadCatalogueJpeg(image));
  const vectors = new Map<string, number[]>();
  const inputs = [...pairs];
  let token = await adc();
  let refreshed = Date.now();
  for (let offset = 0; offset < inputs.length; offset += 4) {
    if (Date.now() - refreshed > 45 * 60_000) {
      token = await adc();
      refreshed = Date.now();
    }
    const results = await Promise.allSettled(inputs.slice(offset, offset + 4).map(async ([key, { image, description }]) => {
      vectors.set(key, await embedImage(jpegs.get(image)!, token, "system:index", "index", description));
    }));
    const failure = results.find(result => result.status === "rejected");
    if (failure) throw failure.reason;
  }
  const writes = changes.map(({ filter, name, description, image }) => ({
    updateOne: { filter, update: { $set: { name, description, embedding2: vectors.get(JSON.stringify([image, description]))! },
      $unset: { embedding: "" } as const } },
  }));
  const modified = await client.withSession(session => session.withTransaction(async () => {
    const result = await products.bulkWrite(writes, { session });
    if (result.matchedCount !== writes.length) throw Error("Seed data changed during migration");
    return result.modifiedCount;
  }));
  console.log("Updated", modified, "products with replacement embeddings");
}

if (import.meta.main) {
  try {
    await migrate(process.argv.slice(2));
  } finally {
    await client.close();
  }
}
