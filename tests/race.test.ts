import { test, expect, afterAll, vi } from "vitest";
import { products, inventory, client, carts, orders } from "../lib/db";
import { addSet, reserve, settle, holdDuration, Conflict } from "../lib/checkout";
import { removeStaleRaces } from "../lib/stock";
import { lastUnitRace } from "../lib/evidence";
import { expireHold } from "../lib/expire-holds";
afterAll(() => client.close());
test("the admin race commits one hold, reports one conflict and removes its SKU", async () => {
  const result = await lastUnitRace();
  expect(result).toMatchObject({ wins: 1, conflicts: 1, available: 0, held: 1 });
  expect(await inventory.findOne({ _id: result.sku })).toBeNull();
});

test("the race cleans up after an unexpected error and never counts it as a stock conflict", async () => {
  const write = vi.spyOn(inventory, "updateOne").mockRejectedValueOnce(new Error("unexpected"));
  try {
    await expect(lastUnitRace()).rejects.toThrow("unexpected");
    const sku = write.mock.calls[0][0]._id;
    expect(sku).toMatch(/^race-/);
    expect(await inventory.findOne({ _id: sku })).toBeNull();
  } finally {
    write.mockRestore();
  }
});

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
    expect(quotes.every(Boolean)).toBe(true);
    const results = await Promise.allSettled(
      quotes.map((c) => reserve(c!._id, c!.revision)),
    );
    const winner = results.find((r) => r.status === "fulfilled")!;
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")?.reason).toBeInstanceOf(
      Conflict,
    );
    const order = winner.value;
    const loser = quotes.find(cart => cart!._id !== order.buyer)!;
    expect(await carts.findOne({ _id: loser._id })).toEqual(loser);
    expect(await carts.findOne({ _id: order.buyer })).toBeNull();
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

test("automatic expiry preserves order history and returns all stock only once", async () => {
  const id = crypto.randomUUID();
  const buyer = crypto.randomUUID();
  const skus = [id + "-a", id + "-b"];
  const now = new Date();
  const created = new Date(now.getTime() - holdDuration);
  const order = {
    _id: id,
    buyer,
    state: "held" as const,
    stripeStarted: false,
    created,
    lines: skus.map((sku) => ({
      sku, qty: 2, price: 2500, category: "lamp" as const,
      name: "test", seller: "test", image: "/item-0.webp",
    })),
    total: 10000,
  };
  try {
    await orders.insertOne(order);
    await inventory.insertMany(skus.map((_id) => ({ _id, available: 3, held: 2 })));
    await expireHold(order, new Date(now.getTime() - 1));
    expect(await orders.findOne({ _id: id })).toMatchObject({ state: "held" });
    expect(await inventory.findOne({ _id: skus[0] })).toMatchObject({ available: 3, held: 2 });
    await Promise.all([expireHold(order, now), expireHold(order, now)]);
    expect(await orders.findOne({ _id: id })).toEqual({ ...order, state: "expired" });
    expect(await settle(buyer, id, "paid")).toMatchObject({ state: "expired" });
    for (const sku of skus)
      expect(await inventory.findOne({ _id: sku })).toMatchObject({ available: 5, held: 0 });
  } finally {
    await orders.deleteOne({ _id: id });
    await inventory.deleteMany({ _id: { $in: skus } });
  }
});

test("recovery removes only expired timestamped race records", async () => {
  const now = Date.now();
  const suffix = crypto.randomUUID();
  const ids = ["race-" + (now - 86400000) + "-" + suffix, "race-" + now + "-" + suffix,
    "race-" + suffix, "race-" + (now - 86400000) + "-custom", "race-" + (now - 7200000) + "-" + suffix];
  try {
    await inventory.insertMany(ids.map(_id => ({ _id, available: 0, held: 1 })));
    await products.insertOne({ _id: suffix, variants: [{ sku: ids[4], price: 1000 }], category: "lamp",
      attributes: { finish: "oak", shade: "cone" }, seller: "U1", name: "fixture", description: "fixture", images: ["/item-0.webp"] });
    await removeStaleRaces(now);
    expect(await inventory.findOne({ _id: ids[0] })).toBeNull();
    expect(await inventory.countDocuments({ _id: { $in: ids } })).toBe(4);
  } finally {
    await products.deleteOne({ _id: suffix });
    await inventory.deleteMany({ _id: { $in: ids } });
  }
});
