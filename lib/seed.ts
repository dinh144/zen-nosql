import { portraitUpdate } from "./portraits.ts";
import { seedCatalog, shops } from "./seed-catalog.ts";
import { client, users, sellers, products, inventory, orders } from "./db.ts";
import { type User, type Order, categories } from "./model.ts";
import { seedPasswords } from "./password.ts";
import type { Collection } from "mongodb";

async function insert<T extends { _id: string }>(
  collection: Collection<T>,
  rows: T[],
) {
  // Only fill gaps. Never reset live stock or orders on a second run.
  const known = new Set<string>(
    (
      await collection
        .find(
          {
            _id: { $in: rows.map((r) => r._id) },
          } as import("mongodb").Filter<T>,
          { projection: { _id: 1 } },
        )
        .toArray()
    ).map((r) => r._id),
  );
  const missing = rows.filter((r) => !known.has(r._id));
  if (missing.length)
    await collection.insertMany(
      missing as import("mongodb").OptionalUnlessRequiredId<T>[],
    );
}
try {
  if (process.env.SEED_PASSWORD)
    throw Error("Replace SEED_PASSWORD with separate buyer, seller and admin passwords");
  const accounts: User[] = Array.from({ length: 20000 }, (_, i) => ({
    _id: "U" + i,
    email: "u" + i + "@zen.example",
    role: i === 0 ? "admin" : i <= 20 ? "seller" : "buyer",
  }));
  await insert(users, accounts);
  await seedPasswords(users, accounts.slice(0, 22), {
    buyer: process.env.SEED_BUYER_PASSWORD,
    seller: process.env.SEED_SELLER_PASSWORD,
    admin: process.env.SEED_ADMIN_PASSWORD,
  });
  await insert(
    sellers,
    shops.map((name, i) => ({ _id: "U" + (i + 1), name })),
  );
  const { catalog, random } = seedCatalog();
  await insert(products, catalog);
  for (const category of categories.slice(4)) {
    const ids = catalog.filter((p) => p.category === category).map((p) => p._id);
    await products.updateMany(
      { _id: { $in: ids }, category, images: ["/desk.webp"] },
      { $set: { images: ["/category-" + category + ".webp"] } },
    );
  }
  const portraits = catalog.flatMap(product => {
    const patch = portraitUpdate(product);
    return patch ? [{ updateOne: patch }] : [];
  });
  if (portraits.length) await products.bulkWrite(portraits);
  await insert(
    inventory,
    catalog.flatMap((p, i) =>
      p.variants.map((v) => ({
        _id: v.sku,
        available: i < 12 ? 100 : Math.floor(random() * 32),
        held: 0,
      })),
    ),
  );
  for (let start = 0; start < 100000; start += 2000) {
    const batch: Order[] = Array.from({ length: 2000 }, (_, j) => {
      const p = catalog[Math.floor(random() ** 2.5 * catalog.length)],
        v = p.variants[0],
        qty = random() < 0.9 ? 1 : 2;
      return {
        _id: "O" + (start + j),
        buyer: "U" + (21 + Math.floor(random() ** 2 * 19979)),
        state: random() < 0.05 ? "cancelled" : "shipped",
        created: new Date(
          Date.UTC(2026, 11, 13) - Math.floor(random() ** 2 * 180 * 86400000),
        ),
        lines: [
          {
            ...v,
            qty,
            name: p.name,
            seller: p.seller,
            category: p.category,
            image: p.images[0],
          },
        ],
        total: qty * v.price,
      };
    });
    await insert(orders, batch);
  }
  for (const c of [users, sellers, products, inventory, orders])
    console.log(c.collectionName, await c.countDocuments());
} finally {
  await client.close();
}
