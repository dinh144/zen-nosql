import { afterAll, expect, test } from "vitest";
import { client, orders, usage, inventory } from "../lib/db.ts";
import { adminReport } from "../lib/reports.ts";
import { mongoEvidence, previewHold } from "../lib/evidence.ts";

afterAll(() => client.close());

test("Vietnam midnight window separates held amounts from paid sales and AI calls", async () => {
  const id = crypto.randomUUID();
  const now = new Date("2000-02-07T00:30:00+07:00");
  const start = new Date("2000-02-01T00:00:00+07:00");
  const line = { seller: id, sku: id, price: 10, qty: 2, category: "lamp" as const, name: "Lamp", image: "/item-0.webp" };
  try {
    const states = ["paid", "shipped", "held", "cancelled", "expired", "paid", "paid"] as const;
    await orders.insertMany(states.map((state, i) => ({
      buyer: id, state, _id: id + i,
      lines: i === 2 ? [{ ...line, sku: "held", qty: 20 }] : [line, line],
      total: i === 2 ? 200 : 40,
      created: [start, now, now, now, now, new Date(start.getTime() - 1), new Date(now.getTime() + 1)][i],
    })));
    await usage.insertOne({ _id: id, buyer: id, model: "test", operation: "photo", input: 1, output: 2, costUSD: 0.01, created: start });
    const report = await adminReport(now);
    expect(report.days[0]).toEqual({ date: "2000-02-01", count: 1, held: 0, amount: 40, reserved: 0 });
    expect(report.days[6]).toEqual({ date: "2000-02-07", count: 1, held: 1, amount: 40, reserved: 200 });
    expect(report.top).toHaveLength(1);
    expect(report.top[0].count).toBe(8);
    expect(report.shops[0].amount).toBe(80);
    expect(report.costs).toHaveLength(1);
    expect(report.costs[0]).toMatchObject({ count: 1, cost: 0.01 });
  } finally {
    await orders.deleteMany({ buyer: id });
    await usage.deleteOne({ _id: id });
  }
});

test("preview reads both stock snapshots and aborts its transaction", async () => {
  const sku = crypto.randomUUID();
  const before = { _id: sku, available: 8, held: 1 };
  try {
    await inventory.insertOne(before);
    expect(await previewHold(sku)).toEqual({ available: 8, held: 1, nextAvailable: 7, nextHeld: 2 });
    expect(await inventory.findOne({ _id: sku })).toEqual(before);
    await inventory.updateOne({ _id: sku }, { $set: { available: 0 } });
    expect(await previewHold(sku)).toBeNull();
  } finally {
    await inventory.deleteOne({ _id: sku });
  }
});

test("admin evidence exposes only counters and ranks from the live query", async () => {
  const result = await mongoEvidence();
  expect(result.plan?.index).toBe("lines.seller_1_created_-1");
  expect(result.plan?.returned).toBe(10);
  expect(result).not.toHaveProperty("seller");
  if (result.retrieval && !result.retrieval.hybrid) expect(result.retrieval.visual).toBeNull();
});
