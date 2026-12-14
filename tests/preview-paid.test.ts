import { afterAll, expect, test } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { client, orders, inventory } from "../lib/db.ts";

afterAll(() => client.close());

test("the preview reports each paid line and rejects writes", async () => {
  const run = (...args: string[]) => promisify(execFile)(process.execPath, ["scripts/preview-paid-test-orders.ts", ...args]);
  const id = crypto.randomUUID();
  const key = "G0";
  const line = { name: "Lamp", category: "lamp" as const, sku: key, seller: "U1", image: "/item-0.webp", price: 5, qty: 1 };
  const order = { _id: id, buyer: id, created: new Date(), total: 15, stripeSession: "cs_test_preview",
    lines: [line, { ...line, sku: id, qty: 2 }], state: "paid" as const };
  const before = await inventory.findOne({ _id: key });
  try {
    await orders.insertOne(order);
    const { stdout } = await run();
    expect(stdout).toContain(id + " | G0 | 1 | 100 | ");
    expect(stdout).toContain(id + " | " + id + " | 2 | ? | ? | unknown");
    await expect(run("--apply")).rejects.toThrow("Read-only");
    expect(await orders.findOne({ _id: id })).toEqual(order);
    expect(await inventory.findOne({ _id: key })).toEqual(before);
  } finally {
    await orders.deleteOne({ _id: id });
  }
}, 15000);
