import { client, db, users, orders, carts, scenes, usage, products, sellers, inventory } from "../lib/db.ts";
import type { Collection, Filter } from "mongodb";
import type { Order } from "../lib/model.ts";

const args = process.argv.slice(2);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const email = new RegExp(uuid.source.slice(0, -1) + "@example\\.test$");
const requested = new Set<string>();
let apply = false;
while (args.length) {
  const flag = args.shift();
  if (flag === "--apply" && !apply) apply = true;
  else if (flag === "--buyer" && args[0] && uuid.test(args[0])) requested.add(args.shift()!);
  else throw Error("Usage: cleanup-test-data.ts [--buyer UUID]... [--apply]");
}
if (apply && !requested.size) throw Error("--apply requires explicit --buyer UUID values");

const safeOrder = {
  _id: uuid,
  $or: [
    { state: { $in: ["cancelled", "expired"] }, stripeSession: { $exists: false } },
    { state: { $in: ["cancelled", "expired"] }, stripeSession: /^cs_test_/ },
  ],
} satisfies Filter<Order>;

try {
  const { counts, manual } = await client.withSession(session => session.withTransaction(async () => {
    // The explicit list is the authority. The fixture shape is an additional guard.
    const account = { _id: { $in: [...requested] }, email, role: "buyer" as const };
    const candidates = await users.distinct("_id", account, { session });
    const manual = await orders.find({ buyer: { $in: candidates }, state: { $in: ["paid", "shipped"] } },
      { session, projection: { _id: 1, buyer: 1, state: 1 } }).toArray();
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
    return { counts: rows, manual };
  }, { readConcern: { level: "snapshot" } }));
  console.log(db.databaseName, apply ? "Deleted matched test records" : "Dry run. No records changed.");
  console.table(counts);
  if (manual.length) {
    console.log("Manual reconciliation required. These orders and their buyers were excluded. No inventory adjustment.");
    console.table(manual);
  }
} finally {
  await client.close();
}
