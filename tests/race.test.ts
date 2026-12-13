import { test, expect, afterAll } from "vitest";
import { products, inventory, client, carts, orders } from "../lib/db";
import { addSet, reserve, settle, Conflict } from "../lib/checkout";
afterAll(() => client.close());
test("two buyers, one unit, full rollback, idempotent retry and release", async () => {
  const sku = crypto.randomUUID(),
    extra = sku + "x";
  const buyers = [crypto.randomUUID(), crypto.randomUUID()];
  const variants = [
    { sku: extra, price: 4000 },
    { sku, price: 5000 },
  ];
  try {
    await products.insertOne({
      _id: sku,
      variants,
      category: "lamp",
      attributes: { shade: "dome", finish: "oak" },
      name: "test",
      description: "test",
      seller: "test",
      images: ["/item-0.webp"],
    });
    await inventory.insertMany([
      { _id: sku, available: 1, held: 0 },
      { _id: extra, available: 5, held: 0 },
    ]);
    expect(await addSet(buyers[0], [{ sku, price: 1 }])).toBeNull();
    const quotes = await Promise.all(buyers.map((b) => addSet(b, variants)));
    const results = await Promise.allSettled(
      quotes.map((c) => reserve(c!._id, c!.revision)),
    );
    const winner = results.find((r) => r.status === "fulfilled")!;
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")?.reason).toBeInstanceOf(
      Conflict,
    );
    const order = winner.value;
    expect(await reserve(order.buyer, order._id)).toEqual(order);
    expect(await orders.countDocuments({ buyer: { $in: buyers } })).toBe(1);
    expect(await inventory.findOne({ _id: sku })).toMatchObject({
      available: 0,
      held: 1,
    });
    expect(await inventory.findOne({ _id: extra })).toMatchObject({
      available: 4,
      held: 1,
    });
    await settle(order.buyer, order._id, "cancelled");
    await settle(order.buyer, order._id, "cancelled");
    expect(await inventory.findOne({ _id: sku })).toMatchObject({
      available: 1,
      held: 0,
    });
  } finally {
    await orders.deleteMany({ buyer: { $in: buyers } });
    await carts.deleteMany({ _id: { $in: buyers } });
    await inventory.deleteMany({ _id: { $in: [sku, extra] } });
    await products.deleteOne({ _id: sku });
  }
});
