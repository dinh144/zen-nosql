import { client, db, users, orders, carts, scenes, usage, products, sellers, inventory } from "../lib/db.ts";
import type { Collection, Filter } from "mongodb";
import type { Order } from "../lib/model.ts";

const args = process.argv.slice(2);
const apply = args.length === 1 && args[0] === "--apply";
if (args.length && !apply) throw Error("Usage: node --env-file=.env scripts/cleanup-test-data.ts [--apply]");

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const email = new RegExp(uuid.source.slice(0, -1) + "@example\\.test$");
const safeOrder = {
  _id: uuid,
  $or: [
    { state: { $in: ["cancelled", "expired"] }, stripeSession: { $exists: false } },
    { state: { $in: ["cancelled", "expired", "paid"] }, stripeSession: /^cs_test_/ },
  ],
} satisfies Filter<Order>;

try {
  const counts = await client.withSession(session => session.withTransaction(async () => {
    // A UUID alone does not prove ownership. Only follow browser registrations
    // with the exact generated email format, and keep any unsettled account.
    const account = { _id: uuid, email, role: "buyer" as const };
    const candidates = await users.distinct("_id", account, { session });
    const protectedBuyers = new Set(await orders.distinct("buyer", {
      buyer: { $in: candidates }, $nor: [safeOrder],
    }, { session }));
    const ids = candidates.filter(id => !protectedBuyers.has(id));
    const buyer = { $in: ids };
    const rows: { collection: string; total: number; nonSeed: number; matched: number }[] = [];
    async function count<T extends { _id: string }>(
      collection: Collection<T>, seed: RegExp | null, filter?: Filter<T>,
    ) {
      const total = await collection.countDocuments({}, { session });
      const seeded = seed ? await collection.countDocuments({ _id: seed } as Filter<T>, { session }) : 0;
      const matched = filter ? await collection.countDocuments(filter, { session }) : 0;
      rows.push({ collection: collection.collectionName, total, nonSeed: total - seeded, matched });
      if (apply && matched && filter) {
        const result = await collection.deleteMany(filter, { session });
        if (result.deletedCount !== matched) throw Error("Cleanup count changed");
      }
    }
    await count(products, /^P(0|[1-9][0-9]{0,2}|[1-4][0-9]{3})$/);
    await count(sellers, /^U([1-9]|1[0-9]|20)$/);
    // Seed products 0–4999 have a base SKU. Only tiers divisible by five
    // after the twelve examples have a second SKU (50–59, 100–109, ...).
    await count(inventory, /^G(0|[1-9][0-9]{0,2}|[1-4][0-9]{3}|(5|[1-9][05]|[1-4][0-9][05])[0-9]-L)$/);
    await count(orders, /^O(0|[1-9][0-9]{0,4})$/, { ...safeOrder, buyer });
    await count(carts, null, { _id: buyer });
    await count(scenes, null, { _id: uuid, buyer });
    await count(usage, null, { buyer, $or: [
      { _id: uuid },
      { model: "quota", $expr: { $eq: ["$_id", { $concat: ["quota:", "$operation", ":", "$buyer"] }] } },
    ] });
    await count(users, /^U(0|[1-9][0-9]{0,3}|1[0-9]{4})$/, { ...account, _id: buyer });
    return rows;
  }, { readConcern: { level: "snapshot" } }));
  console.log(db.databaseName, apply ? "Deleted matched test records" : "Dry run. No records changed.");
  console.table(counts);
} finally {
  await client.close();
}
