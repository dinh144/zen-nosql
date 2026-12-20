import { ranking } from "../../lib/search.ts";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { addSet, reserve, settle } from "../../lib/checkout.ts";
import { client, carts, db, inventory, orders, products } from "../../lib/db.ts";
import { fixtureMongoUri } from "../../e2e/fixture-network.mjs";

process.env.MONGODB_URI = fixtureMongoUri(process.env.MONGODB_URI);
if (process.env.ZEN_E2E_FIXTURE_HAIKU !== "1" || process.env.ZEN_TEST_DB !== "goc_e2e" || db.databaseName !== "goc_e2e") throw Error("Test fixture required");
const work = resolve(process.env.VIDEO_WORK_DIR ?? "video/.work");
mkdirSync(work, { recursive: true });
try {
  const product = await products.findOne({ category: "lamp", embedding2: { $exists: true } });
  const { _id, name, category, variants, embedding2 } = product;
  writeFileSync(resolve(work, "mongo-product.txt"), JSON.stringify({ _id, name, category, variants: variants.slice(0, 1) }, null, 2));
  const indexes = await products.listSearchIndexes().toArray();
  writeFileSync(resolve(work, "mongo-indexes.txt"), indexes.map(index => `${index.name} : ${index.status}`).join("\n"));
  const rows = await products.aggregate(ranking({ category, attributes: "orange dome" }, embedding2)).toArray();
  writeFileSync(resolve(work, "mongo-fusion.txt"), ["$rankFusion : $search + $vectorSearch", "embedding2 · 768 chiều · truy vấn bằng véc-tơ cố định", "Không đo độ liên quan trên hệ thống thật", "", ...rows.slice(0, 3).map(row => `${row._id}  ${row.name}`)].join("\n"));
  const plans = ["orders.find({ 'lines.seller': 'U20',", "  created: { $lt: ISODate('2026-12-13') } })", "  .sort({created: -1}).limit(20)", ""];
  for (const [label,hint] of [["Quét tự nhiên",{$natural:1}],["Chỉ mục ghép",{"lines.seller":1,created:-1}]]) {
    const plan = await orders.find({"lines.seller":"U20",created:{$lt:new Date("2026-12-13")}}).sort({created:-1}).limit(20).hint(hint).explain("executionStats");
    const {nReturned,totalDocsExamined,totalKeysExamined} = plan.executionStats;
    plans.push(label, `  nReturned: ${nReturned}   totalDocsExamined: ${totalDocsExamined}`, `  totalKeysExamined: ${totalKeysExamined}`, "");
  }
  writeFileSync(resolve(work, "mongo-seller.txt"), plans.join("\n"));
  const suffix = crypto.randomUUID();
  const sku = "DEMO-SKU-" + suffix.slice(0, 8);
  const buyer = "video-proof-" + suffix;
  const line = { sku, price: 100000 };
  let id;
  try {
    await products.insertOne({ _id: sku, name: "Món thử", category: "lamp",
      seller: "U1", description: "Chỉ dùng để quay demo", attributes: { finish: "cam", shade: "dome" },
      images: ["/item-0.webp"], variants: [line] });
    await inventory.insertOne({ _id: sku, available: 2, held: 0 });
    const read = async () => JSON.stringify(await inventory.findOne({_id:sku}, {projection:{_id:0,available:1,held:1}}));
    const before = await read();
    const cart = await addSet(buyer, [line]);
    if (!cart) throw Error("Demo cart failed");
    id = cart.revision;
    await reserve(buyer, id);
    const held = await read();
    await settle(buyer, id, "cancelled");
    const released = await read();
    writeFileSync(resolve(work, "mongo-inventory.txt"), "Trước khi giữ\n" + before +
      "\n\nSau khi giữ một đơn vị\n" + held + "\n\nSau khi hủy\n" + released);
  } finally {
    if (id) {
      await settle(buyer, id, "cancelled");
      await orders.deleteOne({ _id: id, buyer });
    }
    await carts.deleteOne({ _id: buyer });
    await inventory.deleteOne({ _id: sku });
    await products.deleteOne({ _id: sku });
  }
} finally {
  await client.close();
}
