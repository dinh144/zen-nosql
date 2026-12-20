import { test, expect, afterAll } from "vitest";
import { client, orders } from "../lib/db";
import type { Order } from "../lib/model";
import { adminReport, sellerReport } from "../lib/reports";
afterAll(() => client.close());
test("seller projection excludes buyer identities and other sellers", async () => {
  const { sales, rows } = await sellerReport("U1");
  expect(rows).toHaveLength(10);
  expect(sales).toHaveLength(10);
  expect(rows.every((p) => p.seller === "U1")).toBe(true);
  for (const o of sales) {
    expect(o).not.toHaveProperty("buyer");
    expect(o.lines.every((l) => l.seller === "U1")).toBe(true);
  }
});
test("week ending 2026-12-13 preserves legacy daily totals", async () => {
  const { days } = await adminReport(new Date("2026-12-14T00:00:00+07:00"), "2026-12-13");
  const recorded = await orders.find({
    created: { $gte: new Date("2026-12-07T00:00:00+07:00"), $lt: new Date("2026-12-14T00:00:00+07:00") },
    state: { $in: ["paid", "shipped", "held"] },
  }, { projection: { _id: 0, state: 1, created: 1, total: 1 } }).toArray();
  const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
  expect(recorded.length).toBeGreaterThan(0);
  const totals = Array.from({ length: 7 }, (_, index) => ({ date: `2026-12-${String(index + 7).padStart(2, "0")}`, count: 0, held: 0, amount: 0, reserved: 0 }));
  for (const order of recorded) {
    const row = totals.find(day => day.date === localDate.format(order.created))!;
    if (order.state === "held") {
      row.held++;
      row.reserved += order.total;
    } else {
      row.count++;
      row.amount += order.total;
    }
  }
  expect(days.map(({ date, count, held, amount, reserved }) => ({ date, count, held, amount, reserved }))).toEqual(totals);
  expect(days.at(-1)?.cumulative).toBe(totals.reduce((sum, row) => sum + row.count, 0));
});

test("empty weeks still contain seven zero-filled Vietnam calendar dates", async () => {
  const { days } = await adminReport(new Date("2000-03-01T12:00:00+07:00"), "2000-03-01");
  expect(days).toEqual(["02-24", "02-25", "02-26", "02-27", "02-28", "02-29", "03-01"].map(date => ({
    date: `2000-${date}`, count: 0, held: 0, amount: 0, reserved: 0, movingAverage: 0, cumulative: 0,
  })));
});

test("rolling and cumulative counts respect lookback, local midnight, and Stripe filtering", async () => {
  const fixture = (time: string, state: Order["state"] = "paid", stripeTest = false): Order => ({
    _id: `report-${time}`, buyer: "report-buyer", created: new Date(`2004-${time}+07:00`), state, stripeTest, total: 10,
    lines: [{ sku: "report-sku", name: "Report fixture", price: 10, qty: 1, category: "desk", seller: "U1", image: "/desk.webp" }],
  });
  const rows = [
    fixture("02-17T23:59:59"), fixture("02-18T00:00:00"), fixture("02-23T23:59:59"),
    fixture("02-24T00:00:00", "shipped"), fixture("02-25T00:00:00", "held", true),
    fixture("02-26T00:00:00", "paid", true), fixture("02-27T00:00:00", "cancelled"),
    fixture("03-01T12:00:00"), fixture("03-01T12:00:01"), fixture("03-02T00:00:00"),
  ];
  try {
    await orders.insertMany(rows);
    const now = new Date("2004-03-01T12:00:00+07:00");
    const filtered = await adminReport(now, "2004-03-01", true);
    expect(filtered.days.map(day => day.count)).toEqual([1, 0, 0, 0, 0, 0, 1]);
    expect(filtered.days.map(day => day.movingAverage)).toEqual([3, 2, 2, 2, 2, 2, 2].map(count => count / 7));
    expect(filtered.days.map(day => day.cumulative)).toEqual([1, 1, 1, 1, 1, 1, 2]);
    expect(filtered.days[1]).toMatchObject({ held: 1, amount: 0, reserved: 10 });
    expect(filtered.tests).toMatchObject({ count: 1, amount: 10 });
    const included = await adminReport(now, "2004-03-01");
    expect(included.days[2]).toMatchObject({ count: 1, amount: 10, movingAverage: 3 / 7, cumulative: 2 });
    expect(included.days.at(-1)).toMatchObject({ movingAverage: 3 / 7, cumulative: 3 });
  } finally {
    await orders.deleteMany({ _id: { $in: rows.map(row => row._id) } });
  }
});
