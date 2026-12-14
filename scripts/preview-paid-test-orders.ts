import { client, db, orders, inventory, users } from "../lib/db.ts";
import { seedCatalog, seedInventory } from "../lib/seed-catalog.ts";

if (process.argv.length !== 2) throw Error("Read-only preview takes no arguments");

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const email = new RegExp(uuid.source.slice(0, -1) + "@example\\.test$");
const { catalog, random } = seedCatalog();
const baseline = new Map(seedInventory(catalog, random).map(row => [row._id, row.available]));

try {
  await client.withSession({ snapshot: true }, async session => {
    const buyers = await users.distinct("_id", { role: "buyer", _id: uuid, email }, { session });
    const candidates = await orders.find({
      state: "paid", $or: [{ stripeSession: /^cs_test_/ }, { buyer: { $in: buyers } }],
    }, { session, projection: { _id: 1, lines: 1 }, maxTimeMS: 10000 }).sort({ _id: 1 }).toArray();
    const quantities = new Map<string, number>();
    for (const order of candidates) for (const { sku, qty } of order.lines)
      quantities.set(sku, (quantities.get(sku) ?? 0) + qty);
    const rows = await inventory.find({ _id: { $in: [...quantities.keys()] } }, { session }).toArray();
    const bySku = new Map(rows.map(row => [row._id, row.available + row.held]));
    console.log(db.databaseName + " | read-only | paid test candidates: " + candidates.length);
    console.log("order | SKU | quantity | seed | available + held | looks restored?");
    for (const order of candidates) for (const { sku, qty } of order.lines) {
      const initial = baseline.get(sku);
      const current = bySku.get(sku);
      const status = initial === undefined || current === undefined ? "unknown"
        : current === initial ? "possibly yes"
        : initial - current === quantities.get(sku) ? "possibly no" : "unknown";
      console.log([order._id, sku, qty, initial ?? "?", current ?? "?", status].join(" | "));
    }
    console.log("SKU totals only. Other sales or stock edits can mask a deduction or restoration.");
  });
} finally {
  await client.close();
}
