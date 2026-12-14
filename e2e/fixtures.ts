import { test as base } from "@playwright/test";
import { unlink } from "node:fs/promises";
import { carts, client, inventory, orders, scenes, usage, users } from "../lib/db.ts";

export const test = base.extend<{ email: string }>({
  email: async ({}, use) => {
    const email = crypto.randomUUID() + "@example.test";
    await using connection = await client.connect();
    try {
      await use(email);
    } finally {
      const user = await users.findOne({ email, role: "buyer" }, { projection: { _id: 1 } });
      if (user) {
        const buyer = user._id;
        if (!/^[a-f0-9-]{36}$/.test(buyer)) throw Error("Unexpected test account ID");
        const photos = await connection.withSession(session => session.withTransaction(async () => {
          // Reverse only this checkout's stock delta, even if an assertion failed mid-hold.
          for await (const order of orders.find({ buyer }, { session })) {
            if (order.state !== "held" && order.state !== "paid") continue;
            for (const { sku, qty } of order.lines) {
              const held = order.state === "held" ? qty : 0;
              const result = await inventory.updateOne(
                { _id: sku, held: { $gte: held } },
                { $inc: { available: qty, held: -held } }, { session },
              );
              if (!result.matchedCount) throw Error("Cannot restore test stock for " + sku);
            }
          }
          await orders.deleteMany({ buyer }, { session });
          await carts.deleteOne({ _id: buyer }, { session });
          const ids = await scenes.distinct("_id", { buyer }, { session });
          await scenes.deleteMany({ buyer }, { session });
          await usage.deleteMany({ buyer }, { session });
          await users.deleteOne({ _id: buyer, email }, { session });
          return ids;
        }));
        for (const id of photos) {
          if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Unexpected test photo ID");
          await unlink(".photos/" + id).catch(error => {
            if (error.code !== "ENOENT") throw error;
          });
        }
      }
    }
  },
});
