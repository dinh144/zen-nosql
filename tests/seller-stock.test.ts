import { afterAll, expect, test } from "vitest";
import { client, products, inventory } from "../lib/db.ts";
import { holdUnits } from "../lib/checkout";
import { changeAvailable } from "../lib/stock.ts";
import { sellerInventory } from "../lib/reports.ts";

afterAll(() => client.close());

test("only the owning seller can change available units without overwriting holds", async () => {
  const sku = crypto.randomUUID();
  const seller = crypto.randomUUID();
  const form = new FormData();
  form.set("sku", sku);
  form.set("available", "4");
  form.set("held", "2");
  try {
    await products.insertOne({
      _id: sku, seller, name: "Test", category: "lamp", description: "Fixture",
      images: ["/item-0.webp"], attributes: { shade: "round", finish: "oak" },
      variants: [{ sku, price: 2000 }],
    });
    await inventory.insertOne({ _id: sku, available: 4, held: 2 });
    expect((await sellerInventory("other", 0, sku)).rows).toEqual([]);
    expect((await sellerInventory(seller, 0, sku)).rows[0].variants[0].stock?.held).toBe(2);
    for (const bad of ["", "-1", "1.5", "1e2", "2147483646", "4"]) {
      form.set("next", bad);
      expect(await changeAvailable(seller, form)).toBe("invalid");
    }
    form.set("next", "0");
    expect(await changeAvailable("other", form)).toBe("conflict");
    form.set("held", "1");
    expect(await changeAvailable(seller, form)).toBe("conflict");
    form.set("held", "2");
    expect(await changeAvailable(seller, form)).toBe("saved");
    form.set("next", "8");
    expect(await changeAvailable(seller, form)).toBe("conflict");
    expect(await inventory.findOne({ _id: sku })).toEqual({ _id: sku, available: 0, held: 2 });
  } finally {
    await inventory.deleteOne({ _id: sku });
    await products.deleteOne({ _id: sku });
  }
});


test("zero-unit inventory adjustment writes int32 counts even with negative zero", async () => {
  const sku = crypto.randomUUID();
  try {
    await inventory.insertOne({ _id: sku, available: 4, held: 0 });
    await client.withSession(session => holdUnits(sku, -0, session));
    expect(await inventory.findOne({ _id: sku, available: { $type: "int" }, held: { $type: "int" } }))
      .toEqual({ _id: sku, available: 4, held: 0 });
  } finally {
    await inventory.deleteOne({ _id: sku });
  }
});
