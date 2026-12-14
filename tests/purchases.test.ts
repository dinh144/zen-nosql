import { afterAll, expect, test } from "vitest";
import { carts, client, products, inventory } from "../lib/db.ts";
import { cartFor, linesByShop, requote } from "../lib/purchases.ts";
import { totalPrice } from "../lib/match.ts";

afterAll(() => client.close());

test("cart reads keep one owner's revision, quantities and per-shop totals", async () => {
  const buyer = crypto.randomUUID();
  const revision = crypto.randomUUID();
  const line = { seller: "U1", name: "Lamp", category: "lamp" as const, price: 5000, sku: "A", qty: 2, image: "/item-0.webp" };
  const lines = [line, { ...line, seller: "U2", sku: "B", qty: 1 }];
  try {
    await carts.insertOne({ _id: buyer, revision, lines });
    expect(await cartFor(crypto.randomUUID())).toBeNull();
    expect(await cartFor(buyer)).toEqual({ revision, lines });
    expect(await cartFor(buyer)).toEqual({ revision, lines });
    const groups = await linesByShop(lines);
    expect(groups.map(({ items }) => totalPrice(items))).toEqual([10000, 5000]);
  } finally {
    await carts.deleteOne({ _id: buyer });
  }
});

test("cart edits reprice, enforce stock, reject stale revisions and remove the last line", async () => {
  const buyer = crypto.randomUUID();
  const sku = crypto.randomUUID();
  const revision = crypto.randomUUID();
  const line = { seller: "U1", name: "Lamp", category: "lamp" as const, price: 5000, sku, qty: 1, image: "/item-0.webp" };
  try {
    await products.insertOne({ _id: sku, name: line.name, category: line.category, seller: line.seller,
      attributes: { shade: "cone", finish: "oak" }, description: "Test", images: [line.image], variants: [{ sku, price: 7000 }] });
    await inventory.insertOne({ _id: sku, available: 3, held: 1 });
    await carts.insertOne({ _id: buyer, revision, lines: [line] });
    for (const input of ["", "-1", "4", "2e1", "1.5", "2147483648"]) {
      expect(await requote(buyer, revision, sku, input)).toBe(false);
    }
    expect(await requote(crypto.randomUUID(), revision, sku, "0")).toBe(false);
    expect(await requote(buyer, revision, sku, "3")).toBe(true);
    expect(await requote(buyer, revision, sku, "0")).toBe(false);
    const updated = (await cartFor(buyer))!;
    expect(updated.lines[0]).toMatchObject({ qty: 3, price: 7000 });
    expect(await requote(buyer, updated.revision, sku, "0")).toBe(true);
    expect(await cartFor(buyer)).toBeNull();
    expect(await inventory.findOne({ _id: sku })).toMatchObject({ available: 3, held: 1 });
  } finally {
    await carts.deleteOne({ _id: buyer });
    await inventory.deleteOne({ _id: sku });
    await products.deleteOne({ _id: sku });
  }
});
