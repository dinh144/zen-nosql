import { portraitUpdate } from "./portraits.ts";
import fixture from "../app/proto/fixture.json" with { type: "json" };
import { client, users, sellers, products, inventory, orders } from "./db.ts";
import {
  type User,
  type Product,
  type Order,
  categories,
  features,
  labels,
} from "./model.ts";
import { seedPasswords } from "./password.ts";
import type { Collection } from "mongodb";

let seed = 144;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const shops = [
  "Mơ",
  "Bến",
  "Hạ",
  "Mây",
  "Lặng",
  "Hiên",
  "Nam",
  "Mưa",
  "Một",
  "An",
  "Dừa",
  "Nắng",
  "Thư",
  "Xinh",
  "Nâu",
  "Vòm",
  "Gỗ",
  "Sỏi",
  "Lam",
  "Trúc",
];
const finishes = [
  "Kem ngà ivory",
  "Xanh rêu moss",
  "Bạc silver",
  "Than graphite",
  "Gỗ oak",
  "Cam orange",
];
const options = [
  ["dome", "cone"],
  ["60 cm", "80 cm"],
  ["over ear", "on ear"],
  ["75%", "TKL"],
  ["palm", "claw"],
  ["mesh", "high"],
  ["70 cm", "80 cm"],
  ["2", "3"],
  ["fern", "pothos"],
  ["felt", "linen"],
];
const floors = [220, 230, 360, 350, 120, 850, 990, 390, 80, 90];
const offers = fixture.slots.flatMap((s) => s.offers);
const collectionNames = [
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

function product(i: number): Product {
  const example = offers.find((o) => o.id === i);
  const c = example ? i % 4 : i % 10;
  const category = categories[c],
    tier = Math.floor(i / 10);
  const name =
    example?.name ?? collectionNames[c][tier % 4];
  const image = example?.id ?? c + 4 * (tier % 3);
  const finish =
    example?.detail.join(" ") ??
    (c < 4
      ? offers.find((o) => o.id === image)!.detail.join(" ")
      : finishes[tier % 6]);
  const feature = options[c][tier % 2];
  const price =
    example?.price ?? (floors[c] + Math.floor(random() * 110) * 10) * 1000;
  const variants = [{ sku: "G" + i, price }];
  if (!example && tier % 5 === 0)
    variants.push({ sku: "G" + i + "-L", price: price + 50000 });
  return {
    _id: "P" + i,
    seller: "U" + (1 + Math.floor(random() ** 2 * 20)),
    name,
    category,
    description:
      labels[category].join(" ") +
      " " +
      name +
      " · " +
      finish +
      " · " +
      feature +
      " · " +
      [
        "dành cho góc nhỏ",
        "phối cùng tông sáng",
        "cho bàn làm việc tại nhà",
        "điểm nhấn tối giản",
      ][tier % 4],
    attributes: { finish, [features[category]]: feature },
    images: [c < 4 ? "/item-" + image + ".webp" : "/category-" + category + ".webp"],
    variants,
  };
}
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
  const catalog = Array.from({ length: 5000 }, (_, i) => product(i));
  await insert(products, catalog);
  const portraits = catalog.flatMap(product => {
    const patch = portraitUpdate(product);
    return patch ? [{ updateOne: patch }] : [];
  });
  if (portraits.length) await products.bulkWrite(portraits);
  await products.bulkWrite(catalog.slice(12).map((p, offset) => {
    const i = offset + 12;
    const previous = shops[Math.floor(i / 10) % 20] + " " + String(i).padStart(4, "0");
    return {
      updateOne: {
        filter: { _id: p._id, name: previous },
        update: { $set: { name: p.name } },
      },
    };
  }));
  for (const category of categories.slice(4)) {
    const ids = catalog.filter((p) => p.category === category).map((p) => p._id);
    await products.updateMany(
      { _id: { $in: ids }, category, images: ["/desk.webp"] },
      { $set: { images: ["/category-" + category + ".webp"] } },
    );
  }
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
