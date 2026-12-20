import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import { client, inventory, orders, scenes, users } from "../lib/db.ts";
import type { Order } from "../lib/model.ts";

vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
const { cleanup } = await import("../scripts/cleanup-live-demo.ts");
const ids: string[] = [];

async function fixture(overrides: Partial<Order> = {}) {
  const id = crypto.randomUUID();
  ids.push(id);
  await inventory.insertOne({ _id: id, available: 2, held: 1 });
  await orders.insertOne({
    _id: id, buyer: "U21", state: "held", created: new Date(), stripeStarted: false, total: 1000,
    lines: [{ sku: id, qty: 1, price: 1000, name: "Fixture", seller: "U1", category: "lamp", image: "/item-0.webp" }],
    ...overrides,
  });
  return id;
}

afterEach(async () => {
  vi.unstubAllGlobals();
  const filter = { _id: { $in: ids } };
  await orders.deleteMany(filter);
  await inventory.deleteMany(filter);
  await scenes.deleteMany(filter);
  await users.deleteMany(filter);
  for (const id of ids.splice(0)) await rm(`.photos/${id}`, { force: true });
});
afterAll(async () => { vi.unstubAllEnvs(); await client.close(); });

test("preflights all buyers, refuses other accounts and deletes only explicit audit UUIDs on apply", async () => {
  const hold = await fixture();
  const buyer = crypto.randomUUID();
  const other = crypto.randomUUID();
  ids.push(buyer, other);
  const email = `zen-w6-${buyer}@example.com`;
  await users.insertOne({ _id: buyer, role: "buyer", email });
  await users.insertOne({ _id: other, role: "admin", email: `zen-w6-${other}@example.com` });
  const mixed = { users: [buyer, other], orders: [hold] };
  await expect(cleanup(mixed, ["--apply"])).rejects.toThrow("non-audit");
  for (const address of [`${email}.invalid`, `other-${email}`, `zen-w${other}@exampleXcom`]) {
    await users.updateOne({ _id: other }, { $set: { role: "buyer", email: address } });
    await expect(cleanup(mixed, ["--apply"])).rejects.toThrow("non-audit");
  }
  await expect(cleanup({ users: ["U21"] }, ["--apply"])).rejects.toThrow();
  expect(await orders.findOne({ _id: hold })).toMatchObject({ state: "held" });
  const plan = { users: [buyer] };
  expect(await cleanup(plan, [])).toEqual([{ type: "user", id: buyer, result: "would delete" }]);
  expect(await users.findOne({ _id: buyer })).not.toBeNull();
  expect(await cleanup(plan, ["--apply"])).toMatchObject([{ result: "deleted" }]);
  expect(await cleanup(plan, ["--apply"])).toMatchObject([{ result: "not found" }]);
  expect(await users.findOne({ _id: other })).not.toBeNull();
});

test("validates the entire plan before changing a hold", async () => {
  const id = await fixture();
  const plan = { orders: [id], scenes: [] };
  for (const bad of [{ orders: [], scenes: [] }, { ...plan, buyer: "U21" }, { ...plan, scenes: [id] },
    { ...plan, orders: [id, "O123"] }, { ...plan, scenes: ["../file"] }, { ...plan, scenes: [{ $ne: null }] }]) {
    await expect(cleanup(bad, ["--apply"])).rejects.toThrow();
  }
  await expect(cleanup(plan, ["--apply", "--all"])).rejects.toThrow();
  expect(await orders.findOne({ _id: id })).toMatchObject({ state: "held" });
});

test("only listed U21 holds and photos change, and a retry does not return stock twice", async () => {
  const hold = await fixture();
  const other = await fixture({ buyer: "U22" });
  const unlisted = await fixture();
  const paid = await fixture({ state: "paid" });
  const own = crypto.randomUUID();
  const foreign = crypto.randomUUID();
  const omitted = crypto.randomUUID();
  await mkdir(".photos", { recursive: true });
  for (const id of [own, foreign, omitted]) {
    ids.push(id);
    await scenes.insertOne({ _id: id, buyer: id === foreign ? "U22" : "U21", created: new Date(),
      slots: [{ category: "lamp", uncertain: false, attributes: "test", box: [0, 0, 1, 1] }] });
    await writeFile(`.photos/${id}`, "fixture", { flag: "wx" });
  }
  const plan = { orders: [hold, other, paid], scenes: [own, foreign] };
  await cleanup(plan, []);
  expect(await scenes.findOne({ _id: own })).not.toBeNull();
  expect(await readFile(`.photos/${own}`, "utf8")).toBe("fixture");
  expect(await inventory.findOne({ _id: hold })).toMatchObject({ available: 2, held: 1 });
  await cleanup(plan, ["--apply"]);
  await cleanup(plan, ["--apply"]);
  expect(await orders.findOne({ _id: hold })).toMatchObject({ state: "cancelled" });
  expect(await inventory.findOne({ _id: hold })).toMatchObject({ available: 3, held: 0 });
  for (const id of [other, paid, unlisted]) {
    expect(await orders.findOne({ _id: id })).toMatchObject({ state: id === paid ? "paid" : "held" });
    expect(await inventory.findOne({ _id: id })).toMatchObject({ available: 2, held: 1 });
  }
  expect(await scenes.findOne({ _id: own })).toBeNull();
  await expect(readFile(`.photos/${own}`)).rejects.toMatchObject({ code: "ENOENT" });
  for (const id of [foreign, omitted]) {
    expect(await scenes.findOne({ _id: id })).not.toBeNull();
    expect(await readFile(`.photos/${id}`, "utf8")).toBe("fixture");
  }
});

test.each(["unpaid", "paid", "unresolved"])("test checkout: %s", async outcome => {
  const stripeSession = "cs_test_demo";
  const id = await fixture({ stripeStarted: true, stripeSession, stripeTest: true });
  const uncertain = await fixture({ stripeStarted: true });
  const plan = { orders: [id, uncertain], scenes: [] };
  const session = { id: stripeSession, client_reference_id: id, livemode: false, currency: "vnd", amount_total: 1000,
    status: outcome === "paid" ? "complete" : "open", payment_status: outcome === "paid" ? "paid" : "unpaid" };
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(session)).mockResolvedValueOnce(
    Response.json({ ...session, status: outcome === "unpaid" ? "expired" : "open" }));
  vi.stubGlobal("fetch", fetch);
  await cleanup(plan, []);
  expect(fetch).not.toHaveBeenCalled();
  const results = await cleanup(plan, ["--apply"]);
  expect(fetch).toHaveBeenCalledTimes(outcome === "paid" ? 1 : 2);
  expect(results[1].result).toBe("manual review");
  expect(await orders.findOne({ _id: id })).toMatchObject({ state: outcome === "unpaid" ? "cancelled" : "held" });
  expect(await inventory.findOne({ _id: id })).toMatchObject(outcome === "unpaid" ? { available: 3, held: 0 } : { available: 2, held: 1 });
});
