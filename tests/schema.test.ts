import { expect, test, afterAll } from "vitest";
import { client, inventory, db } from "../lib/db";
afterAll(() => client.close());
test("nine validated collections and nonnegative stock", async () => {
  expect(
    (await db.listCollections({}, {nameOnly:false}).toArray()).filter(
      (c) => c.options?.validator?.$jsonSchema,
    ),
  ).toHaveLength(9);
  const _id = crypto.randomUUID();
  try {
    await expect(inventory.insertOne({ _id, available: -1, held: 0 })).rejects.toMatchObject({ code: 121 });
  } finally {
    await inventory.deleteOne({ _id });
  }
});

test("intent cache expires by date and rejects malformed entries", async () => {
  const cache = db.collection<{ _id: string; expiresAt: Date; commands: unknown[] }>("studioIntents");
  expect(await cache.indexes()).toContainEqual(expect.objectContaining({
    key: { expiresAt: 1 }, expireAfterSeconds: 0,
  }));
  const _id = crypto.randomUUID().replaceAll("-", "").repeat(2);
  try {
    for (const commands of [[], [{ tool: "purchase" }], [{ tool: "keep", slot: 0 }]]) {
      await expect(cache.insertOne({ _id, expiresAt: new Date(), commands })).rejects.toMatchObject({ code: 121 });
    }
  } finally {
    await cache.deleteOne({ _id });
  }
});
