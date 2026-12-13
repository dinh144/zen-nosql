import { expect, test, afterAll } from "vitest";
import { client, inventory, db } from "../lib/db";
afterAll(() => client.close());
test("eight validated collections and nonnegative stock", async () => {
  expect(
    (await db.listCollections({}, {nameOnly:false}).toArray()).filter(
      (c) => c.options?.validator?.$jsonSchema,
    ),
  ).toHaveLength(8);
  await expect(
    inventory.insertOne({ _id: crypto.randomUUID(), available: -1, held: 0 }),
  ).rejects.toMatchObject({ code: 121 });
});
