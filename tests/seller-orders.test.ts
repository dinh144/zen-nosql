import { afterAll, expect, test } from "vitest";
import { client, orders } from "../lib/db.ts";
import { sellerReceipt, sellerOrderPage, sellerOrderCursor } from "../lib/seller-orders.ts";
import { sellerOrders } from "../lib/reports.ts";

afterAll(() => client.close());

test("database projection returns only the caller’s mixed order lines and no private fields", async () => {
  const id = crypto.randomUUID();
  const created = new Date();
  const line = {
    seller: id, sku: "A", name: "Lamp", category: "lamp" as const,
    qty: 2, price: 4000, image: "/item-0.webp",
  };
  const other = { ...line, sku: "B", seller: crypto.randomUUID() };
  try {
    await orders.insertOne({
      _id: id, state: "cancelled", created, buyer: "private", stripeSession: "private",
      total: 24000, lines: [line, other, line],
    });
    const expected = { _id: id, created, state: "cancelled", stripeTest: true };
    await orders.updateOne({ _id: id }, { $set: { stripeTest: true } });
    expect(await sellerOrders(id).toArray()).toEqual([{ ...expected, lines: [line, line] }]);
    expect(await sellerOrders(other.seller).toArray()).toEqual([{ ...expected, lines: [other] }]);
    expect(await sellerOrders(crypto.randomUUID()).toArray()).toEqual([]);
  } finally {
    await orders.deleteOne({ _id: id });
  }
});

test("seller recent orders use the multikey index for the filter and sort", async () => {
  const { queryPlanner, executionStats } = await sellerOrders("U1").explain("executionStats");
  const plan = JSON.stringify(queryPlanner.winningPlan);
  expect(plan).toContain("lines.seller_1_created_-1");
  expect(plan).not.toContain('"stage":"SORT"');
  const { nReturned, totalDocsExamined, totalKeysExamined } = executionStats;
  console.log("seller recent orders", { nReturned, totalDocsExamined, totalKeysExamined });
  expect(nReturned).toBe(10);
  expect(totalDocsExamined).toBe(nReturned);
});

test("seller finds their oldest receipt and pages without gaps over equal timestamps", async () => {
  const seller = crypto.randomUUID();
  const outsider = crypto.randomUUID();
  const created = new Date("2000-01-01T00:00:00Z");
  const ids = Array.from({ length: 11 }, () => crypto.randomUUID()).sort().reverse();
  const line = { seller, sku: "A", name: "Lamp", category: "lamp" as const, qty: 1, price: 4000, image: "/item-0.webp" };
  const other = { ...line, seller: crypto.randomUUID(), sku: "B" };
  try {
    await orders.insertMany(ids.map(_id => ({ _id, buyer: seller, state: "cancelled", created, total: 8000, lines: [line, other] })));
    const first = await sellerOrderPage(seller);
    expect(first.rows.map(row => row._id)).toEqual(ids.slice(0, 10));
    const next = await sellerOrderPage(seller, first.next);
    expect(next.rows.map(row => row._id)).toEqual(ids.slice(10));
    expect(next.next).toBeUndefined();
    const paging = await sellerOrderCursor(seller, first.next).explain("executionStats");
    expect(JSON.stringify(paging.queryPlanner.winningPlan)).toContain("lines.seller_1_created_-1__id_-1");
    expect(paging.executionStats.totalDocsExamined).toBe(1);
    console.log("seller cursor", { returned: paging.executionStats.nReturned, examined: paging.executionStats.totalDocsExamined });
    expect(await sellerReceipt(seller, ids[10]).next()).toEqual({ _id: ids[10], state: "cancelled", created, lines: [line] });
    expect(await sellerReceipt(outsider, ids[10]).next()).toBeNull();
    const { queryPlanner, executionStats } = await sellerReceipt(seller, ids[10]).explain("executionStats");
    expect(JSON.stringify(queryPlanner.winningPlan)).toContain('"_id_"');
    expect(executionStats.totalDocsExamined).toBe(1);
    console.log("seller exact receipt", { returned: executionStats.nReturned, examined: executionStats.totalDocsExamined });
  } finally {
    await orders.deleteMany({ _id: { $in: ids } });
  }
});
