import { afterAll, expect, test } from "vitest";
import { carts, client } from "../lib/db.ts";
import { cartFor, linesByShop } from "../lib/purchases.ts";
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
