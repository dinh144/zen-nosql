import { expect, test, afterAll } from "vitest";
import { client, inventory, db } from "../lib/db";
afterAll(() => client.close());
test("eight validated collections and nonnegative stock", async () => {
  expect(
    (await db.listCollections({}, {nameOnly:false}).toArray()).filter(
      (c) => c.options?.validator?.$jsonSchema,
    ),
  ).toHaveLength(8);
  const _id = crypto.randomUUID();
  try {
    await expect(inventory.insertOne({ _id, available: -1, held: 0 })).rejects.toMatchObject({ code: 121 });
  } finally {
    await inventory.deleteOne({ _id });
  }
});
