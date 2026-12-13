import { test, expect, afterAll } from "vitest";
import { client } from "../lib/db";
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
test("seven Vietnam calendar dates with counts", async () => {
  const report = await adminReport();
  expect(report.days).toHaveLength(7);
  expect(report.days.every((d) => d.count >= 0)).toBe(true);
});
