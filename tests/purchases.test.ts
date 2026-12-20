import { afterAll, expect, test } from "vitest";
import { carts, client, products, inventory, orders } from "../lib/db.ts";
import { addLine, cartFor, cartStock, linesByShop, requote, recentOrders, receiptFor } from "../lib/purchases.ts";
import { totalPrice } from "../lib/match.ts";

afterAll(() => client.close());

test("addLine rejects a new item in a full cart but permits increments", async () => {
  const buyer = crypto.randomUUID(), sku = crypto.randomUUID(), other = crypto.randomUUID();
  const line = { sku, category: "lamp" as const, image: "/item-0.webp", seller: "S1", name: "Lamp", price: 5000, qty: 1 };
  try {
    await products.insertOne({ _id: sku, name: line.name, category: line.category, seller: line.seller, attributes: { shade: "cone", finish: "oak" }, description: "Test", images: [line.image], variants: [{ sku, price: 5000 }, { sku: other, price: 5000 }] });
    await inventory.insertMany([{ _id: sku, available: 2, held: 0 }, { _id: other, available: 1, held: 0 }]);
    await carts.insertOne({ _id: buyer, revision: crypto.randomUUID(), lines: [line, ...Array.from({ length: 49 }, (_, index) => ({ ...line, sku: `extra-${index}` }))] });
    expect(await addLine(buyer, other)).toBe(false);
    expect(await addLine(buyer, sku)).toBe(true);
    expect((await carts.findOne({ _id: buyer }))?.lines).toHaveLength(50);
    expect((await carts.findOne({ _id: buyer }))?.lines[0].qty).toBe(2);
  } finally {
    await carts.deleteOne({ _id: buyer });
    await inventory.deleteMany({ _id: { $in: [sku, other] } });
    await products.deleteOne({ _id: sku });
  }
});

test("addLine preserves the cart, checks stock and changes revision", async () => {
  const buyer = crypto.randomUUID(), sku = crypto.randomUUID();
  try {
    await products.insertOne({ _id: sku, name: "Lamp", category: "lamp", seller: "S1", attributes: { shade: "cone", finish: "oak" }, description: "Test", images: ["/item-0.webp"], variants: [{ sku, price: 5000 }] });
    await inventory.insertOne({ _id: sku, available: 2, held: 0 });
    expect(await addLine(buyer, sku)).toBe(true);
    const first = (await carts.findOne({ _id: buyer }))!;
    expect(first.lines).toMatchObject([{ sku, qty: 1, price: 5000 }]);
    expect(await addLine(buyer, sku)).toBe(true);
    const second = (await carts.findOne({ _id: buyer }))!;
    expect(second.revision).not.toBe(first.revision);
    expect(second.lines).toMatchObject([{ sku, qty: 2 }]);
    expect(await addLine(buyer, sku)).toBe(false);
    expect(await addLine(buyer, "missing")).toBe(false);
    expect(await carts.findOne({ _id: buyer })).toEqual(second);
  } finally {
    await carts.deleteOne({ _id: buyer });
    await inventory.deleteOne({ _id: sku });
    await products.deleteOne({ _id: sku });
  }
});

test("legacy demo thumbnails resolve to portraits without rewriting cart or receipt data", async () => {
  const buyer = crypto.randomUUID();
  const revision = crypto.randomUUID();
  const id = crypto.randomUUID();
  const line = { sku: "G0", category: "lamp" as const, image: "/item-0.webp",
    seller: "U1", name: "Nấm", price: 790000, qty: 1 };
  const custom = { ...line, sku: "G4", image: "/custom.webp" };
  const unrelated = { ...line, sku: "G1", image: "/item-1.webp" };
  const lines = [line, custom, unrelated];
  const expected = [{ ...line, image: "/portraits/v1/lamp-tangerine-dome.webp" }, custom, unrelated];
  try {
    await carts.insertOne({ _id: buyer, revision, lines });
    await orders.insertOne({ _id: id, buyer, created: new Date(), state: "paid", lines, total: totalPrice(lines) });
    expect(await cartFor(buyer)).toEqual({ revision, lines: expected });
    expect(await receiptFor(buyer, id)).toMatchObject({ lines: expected, total: totalPrice(lines) });
    expect((await carts.findOne({ _id: buyer }))?.lines).toEqual(lines);
    expect((await orders.findOne({ _id: id }))?.lines).toEqual(lines);
  } finally {
    await carts.deleteOne({ _id: buyer });
    await orders.deleteOne({ _id: id });
  }
});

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

test("recent orders use buyer index, project summed units and protect receipt ownership", async () => {
  const buyer = crypto.randomUUID();
  const id = crypto.randomUUID();
  const line = { seller: "U1", name: "Lamp", category: "lamp" as const, sku: "A", qty: 2, price: 10, image: "/item-0.webp" };
  try {
    await orders.insertOne({ _id: id, buyer, created: new Date(), state: "paid", lines: [line], total: 20, stripeSession: "private" });
    const [summary] = await recentOrders(buyer).toArray();
    expect(summary).toMatchObject({ _id: id, quantity: 2, total: 20 });
    for (const key of ["lines", "buyer", "stripeSession"]) expect(summary).not.toHaveProperty(key);
    expect(await receiptFor(buyer, id)).not.toHaveProperty("stripeSession");
    expect(await receiptFor(crypto.randomUUID(), id)).toBeNull();
    expect(await receiptFor(buyer, "../orders")).toBeNull();
    const { queryPlanner, executionStats } = await recentOrders("U21").explain("executionStats");
    expect(JSON.stringify(queryPlanner.winningPlan)).toContain("buyer_1_created_-1");
    expect(executionStats.totalDocsExamined).toBe(executionStats.nReturned);
    expect(executionStats.nReturned).toBeLessThanOrEqual(10);
  } finally {
    await orders.deleteOne({ _id: id });
  }
});

test("removing two unavailable lines rotates the revision and keeps the remaining quote", async () => {
  const buyer = crypto.randomUUID();
  const revision = crypto.randomUUID();
  const missing = crypto.randomUUID(), soldOut = crypto.randomUUID(), sku = crypto.randomUUID();
  const lines = [missing, soldOut, sku].map(code => ({ sku: code, seller: buyer, name: "Lamp",
    category: "lamp" as const, price: 1000, qty: 1, image: "/item-0.webp" }));
  try {
    await products.insertOne({ _id: buyer, seller: buyer, name: "Lamp", category: "lamp",
      attributes: { shade: "cone", finish: "oak" }, description: "Fixture", images: [lines[0].image],
      variants: [{ sku: soldOut, price: 2000 }, { sku, price: 3000 }] });
    await inventory.insertMany(lines.map(({ sku }) => ({ _id: sku, available: sku === soldOut ? 0 : 3, held: 0 })));
    await carts.insertOne({ _id: buyer, revision, lines });
    const stock = await cartStock(lines);
    expect(stock.has(missing)).toBe(false);
    expect(stock.get(soldOut)).toBe(0);
    expect(await requote(buyer, revision, soldOut, "0")).toBe(true);
    expect(await requote(buyer, revision, missing, "0")).toBe(false);
    const updated = (await cartFor(buyer))!;
    expect(await requote(buyer, updated.revision, missing, "0")).toBe(true);
    expect((await cartFor(buyer))?.lines).toEqual([{ ...lines[2], price: 3000 }]);
  } finally {
    await carts.deleteOne({ _id: buyer });
    await inventory.deleteMany({ _id: { $in: [missing, soldOut, sku] } });
    await products.deleteOne({ _id: buyer });
  }
});
