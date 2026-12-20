import { afterAll, afterEach, expect, test, vi } from "vitest";
import { client, orders, inventory } from "../lib/db.ts";
import type { Order } from "../lib/model.ts";

vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
vi.mock("../lib/auth", () => ({ current: async () => ({ _id: buyer, role: "buyer" }) }));
const { expireHold, expireHolds } = await import("../lib/expire-holds.ts");
const { expiredStripeState } = await import("../lib/stripe.ts");
const { release } = await import("../app/actions");
const created = new Date("2001-01-01T00:00:00.500Z");
const now = new Date("2001-01-01T01:00:00Z");
const buyer = crypto.randomUUID();

async function fixture() {
  const sku = crypto.randomUUID();
  const order: Order = {
    _id: sku, state: "held", buyer, created, total: 1000, stripeStarted: true,
    lines: [{ sku, qty: 1, price: 1000, name: "Fixture", seller: "U1", category: "lamp", image: "/item-0.webp" }],
  };
  await orders.insertOne(order);
  await inventory.insertOne({ _id: sku, available: 0, held: 1 });
  return order;
}

afterEach(async () => {
  vi.unstubAllGlobals();
  const ids = await orders.distinct("_id", { buyer });
  await orders.deleteMany({ buyer });
  await inventory.deleteMany({ _id: { $in: ids } });
});
afterAll(async () => { vi.unstubAllEnvs(); await client.close(); });

test.each(["cancelled", "paid", "retry"] as const)("buyer cancellation with a saved session: %s", async outcome => {
  const order = await fixture();
  const stripeSession = "cs_test_cancel";
  await orders.updateOne({ _id: order._id }, { $set: { stripeSession, created: new Date() } });
  const open = { id: stripeSession, client_reference_id: order._id, livemode: false,
    currency: "vnd", amount_total: order.total, status: "open", payment_status: "unpaid" };
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(open));
  if (outcome === "cancelled") {
    fetch.mockResolvedValueOnce(Response.json({ ...open, status: "expired" }));
  } else {
    fetch.mockResolvedValueOnce(new Response(null, { status: 400 }));
    if (outcome === "paid") {
      fetch.mockResolvedValueOnce(Response.json({ ...open, status: "complete", payment_status: "paid" }));
    } else {
      fetch.mockRejectedValueOnce(Error("offline"));
    }
  }
  vi.stubGlobal("fetch", fetch);

  const released = await release(order._id);
  if (outcome === "retry") expect(released).toBeNull();
  else expect(released).toMatchObject({ state: outcome, stripeTest: true });
  expect(fetch.mock.calls.map(([url, init]) => [new URL(url).pathname, init?.method ?? "GET"])).toEqual([
    ["/v1/checkout/sessions/" + stripeSession, "GET"],
    ["/v1/checkout/sessions/" + stripeSession + "/expire", "POST"],
    ...(outcome === "cancelled" ? [] : [["/v1/checkout/sessions/" + stripeSession, "GET"]]),
  ]);
  expect(await orders.findOne({ _id: order._id })).toMatchObject({ state: outcome === "retry" ? "held" : outcome });
  expect(await inventory.findOne({ _id: order._id })).toMatchObject({
    available: outcome === "cancelled" ? 1 : 0, held: outcome === "retry" ? 1 : 0,
  });
  if (outcome !== "retry") {
    expect(await release(order._id)).toMatchObject({ state: outcome });
    expect(fetch).toHaveBeenCalledTimes(outcome === "cancelled" ? 2 : 3);
  }
});

test("a pending checkout creation or changed session prevents buyer cancellation", async () => {
  const order = await fixture();
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(await release(order._id)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();

  const stripeSession = "cs_test_changed";
  await orders.updateOne({ _id: order._id }, { $set: { stripeSession } });
  fetch.mockImplementationOnce(async () => {
    await orders.updateOne({ _id: order._id }, { $set: { stripeSession: "cs_test_replaced" } });
    return Response.json({ id: stripeSession, client_reference_id: order._id, livemode: false,
      currency: "vnd", amount_total: order.total, status: "expired", payment_status: "unpaid" });
  });
  expect(await release(order._id)).toMatchObject({ state: "held" });
  expect(await inventory.findOne({ _id: order._id })).toMatchObject({ available: 0, held: 1 });
});

for (const paid of [true, false]) test("10,001 sessions resume without premature release, final payment " + paid, async () => {
  const order = await fixture();
  const sessions = Array.from({ length: 10001 }, (_, i) => ({
    id: "cs_test_" + i, client_reference_id: i === 10000 && paid ? order._id : "other",
    livemode: false, currency: "vnd", amount_total: 1000, status: "complete", payment_status: "paid",
  }));
  const seen: number[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const params = new URL(url).searchParams;
    expect(params.get("created[gte]")).toBe(String(Math.floor(+created / 1000)));
    expect(params.get("created[lte]")).toBe(String(Math.floor((+created + 45 * 60000) / 1000)));
    expect(params.get("limit")).toBe("100");
    const cursor = params.get("starting_after");
    const offset = cursor ? sessions.findIndex(row => row.id === cursor) + 1 : 0;
    seen.push(offset);
    return Response.json({ data: sessions.slice(offset, offset + 100), has_more: offset + 100 < sessions.length });
  });
  for (let sweep = 0; sweep < 105; sweep++) {
    const before = seen.length;
    const row = (await orders.findOne({ _id: order._id }))!;
    await expireHold(row, now);
    expect(seen.length - before).toBeLessThanOrEqual(4);
    if (seen.at(-1) === 10000) break;
    expect(await inventory.findOne({ _id: order._id })).toMatchObject({ available: 0, held: 1 });
    expect(await orders.findOne({ _id: order._id })).toMatchObject({ state: "held" });
  }
  expect(seen).toEqual(Array.from({ length: 101 }, (_, i) => i * 100));
  const settled = await orders.findOne({ _id: order._id });
  expect(settled?.state).toBe(paid ? "paid" : "expired");
  expect(settled?.stripeTest).toBe(paid ? true : undefined);
  expect(settled).not.toHaveProperty("stripeRecoveryAfter");
  expect(await inventory.findOne({ _id: order._id })).toMatchObject({ available: paid ? 0 : 1, held: 0 });
}, 15000);

test("errors and incomplete provider replies preserve the last conclusive cursor", async () => {
  const order = await fixture();
  const first = { id: "cs_test_first", client_reference_id: "other" };
  const pending = { id: "cs_test_pending", client_reference_id: order._id, livemode: false,
    currency: "vnd", amount_total: 1000, status: "complete", payment_status: "unpaid" };
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ data: [first], has_more: true }))
    .mockRejectedValueOnce(Error("offline"));
  vi.stubGlobal("fetch", fetch);
  await expect(expireHold(order, now)).rejects.toThrow("offline");
  for (const page of [{ data: [], has_more: true }, { data: [] }, { data: [pending], has_more: false },
    { data: [{ ...pending, status: "expired", amount_total: 2 }], has_more: false }]) {
    fetch.mockResolvedValueOnce(Response.json(page));
    await expireHold((await orders.findOne({ _id: order._id }))!, now);
    expect(new URL(fetch.mock.calls.at(-1)![0]).searchParams.get("starting_after")).toBe(first.id);
    expect(await orders.findOne({ _id: order._id })).toMatchObject({ state: "held" });
    expect(await inventory.findOne({ _id: order._id })).toMatchObject({ available: 0, held: 1 });
  }
  fetch.mockResolvedValueOnce(Response.json({ data: [{ ...pending, payment_status: "paid" }], has_more: false }));
  await expireHold((await orders.findOne({ _id: order._id }))!, now);
  expect((await orders.findOne({ _id: order._id }))?.state).toBe("paid");
});

test("the sweep shares a provider budget and rotates past unresolved orders", async () => {
  const rows = await Promise.all(Array.from({ length: 30 }, fixture));
  const visited = new Set<string>();
  const fetch = vi.fn(async (url: string) => {
    const id = url.split("/").at(-1)!;
    visited.add(id);
    return Response.json({ id, client_reference_id: id.slice(8).replaceAll("_", "-"), livemode: false,
      currency: "vnd", amount_total: 1000, status: "complete", payment_status: "unpaid" });
  });
  vi.stubGlobal("fetch", fetch);
  for (const row of rows)
    await orders.updateOne({ _id: row._id }, { $set: { stripeSession: "cs_test_" + row._id.replaceAll("-", "_") } });
  for (let i = 0; i < 5; i++) {
    fetch.mockClear();
    await expireHolds(now);
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(12);
  }
  expect(visited.size).toBe(30);
  expect(await orders.countDocuments({ buyer, state: "held" })).toBe(30);
});

test("a stored session never falls back to a list or trusts a different ID", async () => {
  const order = await fixture();
  order.stripeSession = "cs_test_expected";
  const fetch = vi.fn(async () => Response.json({ id: "cs_test_other", client_reference_id: order._id,
    livemode: false, currency: "vnd", amount_total: 1000, status: "expired", payment_status: "unpaid" }));
  vi.stubGlobal("fetch", fetch);
  expect(await expiredStripeState(order)).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("a session saved during the scan prevents a stale release", async () => {
  const order = await fixture();
  vi.stubGlobal("fetch", async () => {
    await orders.updateOne({ _id: order._id }, { $set: { stripeSession: "cs_test_late" } });
    return Response.json({ data: [], has_more: false });
  });
  await expireHold(order, now);
  expect((await orders.findOne({ _id: order._id }))?.state).toBe("held");
  expect(await inventory.findOne({ _id: order._id })).toMatchObject({ available: 0, held: 1 });
});

test("a page of uncertain identity cannot count as proof of no payment", async () => {
  const order = await fixture();
  vi.stubGlobal("fetch", async () => Response.json({ data: [{ id: "cs_test_unidentified" }], has_more: false }));
  await expireHold(order, now);
  expect((await orders.findOne({ _id: order._id }))?.state).toBe("held");
});

test("an expiry response cannot replace the requested session with a different one", async () => {
  const order = await fixture();
  const session = { id: "cs_test_first", client_reference_id: order._id, livemode: false,
    currency: "vnd", amount_total: 1000, status: "open", payment_status: "unpaid" };
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ data: [session], has_more: false }))
    .mockResolvedValueOnce(Response.json({ ...session, id: "cs_test_second", status: "expired" }));
  vi.stubGlobal("fetch", fetch);
  await expireHold(order, now);
  expect((await orders.findOne({ _id: order._id }))?.state).toBe("held");
  expect(fetch).toHaveBeenCalledTimes(2);
});
