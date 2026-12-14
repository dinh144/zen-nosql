import { afterAll, expect, test } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { users, orders, client, inventory } from "../lib/db.ts";

afterAll(() => client.close());

test("cleanup requires explicit IDs, protects every paid buyer and never credits stock", async () => {
  const run = (...args: string[]) => promisify(execFile)(process.execPath, ["scripts/cleanup-test-data.ts", ...args]);
  const ids = Array.from({ length: 4 }, () => crypto.randomUUID());
  const [paid, eligible, unrelated, held] = ids;
  const line = { name: "Lamp", category: "lamp" as const, sku: paid, seller: "U1", image: "/item-0.webp", price: 5, qty: 1 };
  const records = [paid, paid, eligible, held].map((buyer, i) => ({
    _id: crypto.randomUUID(), buyer, lines: [line], total: 5, created: new Date(),
    state: (["paid", "expired", "expired", "held"] as const)[i], ...(i === 0 && { stripeSession: "cs_test_demo" }),
  }));
  try {
    await users.insertMany(ids.map(_id => ({ _id, role: "buyer" as const, email: crypto.randomUUID() + "@example.test" })));
    await orders.insertMany(records);
    await inventory.insertOne({ _id: paid, available: 4, held: 1 });
    const args = [paid, eligible, held].flatMap(id => ["--buyer", id]);
    const preview = await run(...args);
    expect(preview.stdout).toContain("Manual reconciliation");
    expect(preview.stdout).toContain(records[0]._id);
    expect(await users.countDocuments({ _id: { $in: ids } })).toBe(4);
    await expect(run("--apply")).rejects.toThrow();
    await expect(run("--apply", "--buyer", "U1")).rejects.toThrow();
    await run("--apply", ...args);
    await run("--apply", ...args);
    expect(await users.findOne({ _id: eligible })).toBeNull();
    for (const _id of [paid, unrelated, held]) expect(await users.findOne({ _id })).toBeTruthy();
    expect(await orders.countDocuments({ buyer: paid })).toBe(2);
    expect(await orders.countDocuments({ buyer: held })).toBe(1);
    expect(await orders.countDocuments({ buyer: eligible })).toBe(0);
    expect(await inventory.findOne({ _id: paid })).toMatchObject({ available: 4, held: 1 });
  } finally {
    await orders.deleteMany({ buyer: { $in: ids } });
    await users.deleteMany({ _id: { $in: ids } });
    await inventory.deleteOne({ _id: paid });
  }
}, 20000);
