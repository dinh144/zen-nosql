import { afterAll, expect, test, vi } from "vitest";
import { client, orders, usage, inventory } from "../lib/db.ts";
import { adminReport } from "../lib/reports.ts";
import * as embeddings from "../lib/embed.ts";
import { compareSearch, mongoEvidence, previewHold } from "../lib/evidence.ts";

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
    expect(report.days[0]).toEqual({ date: "2000-02-01", count: 1, held: 0, amount: 40, reserved: 0, movingAverage: 2 / 7, cumulative: 1 });
    expect(report.days[6]).toEqual({ date: "2000-02-07", count: 1, held: 1, amount: 40, reserved: 200, movingAverage: 2 / 7, cumulative: 2 });
    expect(report.top).toHaveLength(1);
    expect(report.top[0].count).toBe(8);
    expect(report.shops[0].amount).toBe(80);
    expect(report.costs).toHaveLength(1);
    expect(report.costs[0]).toMatchObject({ count: 1, cost: 0.01 });
    const later = new Date("2000-03-10T00:00:00+07:00");
    for (const end of [undefined, "2000-02-31", "2000-03-11", "invalid"]) {
      const latest = await adminReport(later, end);
      expect(latest.selected).toBe(false);
      expect(latest.end).toBe("2000-02-07");
      expect(latest.days[6].count).toBe(2);
    }
    await orders.insertOne({ buyer: id, _id: id + "-new", lines: [line], total: 20, created: later, state: "held" });
    expect((await adminReport(later)).end).toBe("2000-02-07");
    expect((await adminReport(later, "2000-03-10")).days[6].reserved).toBe(20);
    await orders.updateOne({ _id: id + "-new" }, { $set: { state: "cancelled" } });
    expect((await adminReport(later)).end).toBe("2000-02-07");
    expect((await adminReport(later, "2000-03-10")).days[6].reserved).toBe(0);
    const previous = await adminReport(later, "2000-01-31");
    expect(previous.days[6]).toMatchObject({ date: "2000-01-31", count: 1 });
    expect(previous.costs).toHaveLength(0);
    const quiet = await adminReport(later, "2000-03-01");
    expect(quiet.days[0].date).toBe("2000-02-24");
    expect(quiet.days.every(day => day.count === 0 && day.held === 0)).toBe(true);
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

test("each ranking comparison embeds fresh text and never substitutes a stored vector on failure", async () => {
  const token = vi.spyOn(embeddings, "adc").mockResolvedValue("test");
  const embed = vi.spyOn(embeddings, "embed").mockRejectedValue(new Error("offline"));
  try {
    const first = await compareSearch("admin", "orange dome", "lamp");
    const second = await compareSearch("admin");
    expect(embed).toHaveBeenCalledTimes(2);
    expect(embed).toHaveBeenCalledWith(first.query, "test", "RETRIEVAL_QUERY", "admin", "comparison");
    expect(first.query).toBe("orange dome Lamp");
    expect(first.fallback).toBe(true);
    expect(first.hybrid).toBeNull();
    expect(second.hybrid).toBeNull();
  } finally {
    token.mockRestore();
    embed.mockRestore();
  }
});

test("admin evidence exposes only counters and ranks from the live query", async () => {
  const result = await mongoEvidence();
  expect(result.sourceSku).toBe("G4");
  expect(result.plan?.index).toBe("lines.seller_1_created_-1");
  expect(result.plan?.returned).toBe(10);
  expect(result.cursorPlan).toMatchObject({
    index: "lines.seller_1_created_-1__id_-1", returned: 11, blockingSort: false,
  });
  expect(result.cursorPlan!.keys).toBeGreaterThanOrEqual(11);
  expect(result.cursorPlan!.examined).toBeGreaterThanOrEqual(11);
  expect(result).not.toHaveProperty("seller");
  if (result.retrieval) {
    expect(result.retrieval.winningSku).toBe(result.sku);
    if (!result.retrieval.hybrid) expect(result.retrieval.visual).toBeNull();
  }
});

test("the epoch week counts provider calls but never quota reservations", async () => {
  const buyer = crypto.randomUUID();
  const call = { buyer, input: 0, output: 0, created: new Date(0), costUSD: 0 };
  try {
    await usage.insertMany([
      { ...call, _id: buyer, model: "quota", admissions: [] },
      { ...call, _id: buyer + "-call", model: buyer },
    ]);
    const report = await adminReport(new Date(), "1970-01-01");
    expect(report.costs.some(row => row._id.model === "quota")).toBe(false);
    expect(report.costs.find(row => row._id.model === buyer)?.count).toBe(1);
  } finally {
    await usage.deleteMany({ buyer });
  }
});

test("the selected week uses current state and excludes only recorded Stripe tests", async () => {
  const buyer = crypto.randomUUID();
  const created = new Date("1996-03-01T18:00:00Z");
  const line = { seller: buyer, sku: buyer, price: 5000, qty: 1, category: "lamp" as const, name: "Lamp", image: "/item-0.webp" };
  const order = { buyer, created, lines: [line], total: line.price, state: "paid" as const };
  try {
    await orders.insertMany([
      { ...order, _id: buyer, stripeTest: true },
      { ...order, _id: buyer + "-latest-test", stripeTest: true, created: new Date("1996-03-10T06:00:00Z") },
      { ...order, _id: buyer + "-legacy", stripeSession: "cs_test_unclassified" },
      { ...order, _id: buyer + "-held", state: "held" },
    ]);
    const asOf = new Date("1996-03-11T06:00:00Z");
    expect((await adminReport(asOf)).end).toBe("1996-03-10");
    expect((await adminReport(asOf, undefined, true)).end).toBe("1996-03-02");
    const read = (exclude = false) => adminReport(new Date(), "1996-03-02", exclude);
    const all = await read();
    expect(all.days[6]).toMatchObject({ count: 2, amount: 10000, held: 1 });
    expect(all.tests).toMatchObject({ count: 1, amount: 5000 });
    const filtered = await read(true);
    expect(filtered.days[6]).toMatchObject({ count: 1, amount: 5000, held: 1 });
    expect(filtered.top[0].count).toBe(1);
    expect(filtered.shops[0].amount).toBe(5000);
    await orders.updateOne({ _id: buyer + "-held" }, { $set: { state: "cancelled" } });
    expect((await read()).days[6]).toMatchObject({ count: 2, held: 0, reserved: 0 });
  } finally {
    await orders.deleteMany({ buyer });
  }
});
