import { afterAll, expect, test } from "vitest";
import { client, orders } from "../lib/db.ts";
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
