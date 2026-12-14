import { afterAll, expect, test, vi } from "vitest";
import { client, inventory, orders } from "../lib/db.ts";

const buyer = crypto.randomUUID();
vi.mock("../lib/auth", () => ({ current: async () => ({ _id: buyer, role: "buyer" }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "en-dark" }) }) }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw Error(path); } }));
afterAll(() => client.close());

test("Stripe return redirects only verified paid sessions to their owned receipt", async () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
  const id = crypto.randomUUID();
  const session = { id: "cs_test_demo", livemode: false, payment_status: "paid", currency: "vnd",
    amount_total: 101, client_reference_id: id };
  const request = new Request("http://localhost/paid?id=" + session.id);
  vi.stubGlobal("fetch", async () => Response.json(session));
  try {
    const { GET } = await import("../app/paid/route");
    await orders.insertOne({
      _id: id, buyer, created: new Date(), state: "held", total: 100, stripeStarted: false,
      lines: [{ name: "Fixture", image: "/item-0.webp", sku: id, category: "lamp", seller: "U1", qty: 1, price: 100 }],
    });
    await inventory.insertOne({ _id: id, available: 0, held: 1 });
    await expect(GET(request)).rejects.toThrow("payment=unverified");
    expect((await orders.findOne({ _id: id }))?.state).toBe("held");
    session.amount_total = 100;
    const { reconcileStripeEvent, stripeSession } = await import("../lib/stripe");
    const held = (await orders.findOne({ _id: id }))!;
    const create = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ...session, status: "open", payment_status: "unpaid",
      url: "https://checkout.stripe.com/test" }));
    vi.stubGlobal("fetch", create);
    await stripeSession(held);
    expect((await orders.findOne({ _id: id }))?.stripeTest).toBe(true);
    const [, init] = create.mock.calls[0];
    expect((init.body as URLSearchParams).get("locale")).toBe("en");
    const cancel = (init.body as URLSearchParams).get("cancel_url")!;
    expect(new URL(cancel).pathname).toBe("/paid");
    await expect(GET(new Request(cancel))).rejects.toThrow("/orders/" + id + "?lang=en&theme=dark");
    await expect(GET(new Request(cancel.replace(id, crypto.randomUUID())))).rejects.toThrow("/orders?lang=en&theme=dark");
    expect(create).toHaveBeenCalledTimes(1);
    vi.stubGlobal("fetch", async () => Response.json(session));
    for (const [saved, returned] of [["cs_test_other", "cs_test_demo"], ["cs_test_demo", "cs_test_other"]]) {
      await orders.updateOne({ _id: id }, { $set: { stripeSession: saved } });
      session.id = returned;
      await expect(GET(request)).rejects.toThrow("payment=unverified");
      await reconcileStripeEvent("checkout.session.completed", "cs_test_demo");
      expect((await orders.findOne({ _id: id }))?.state).toBe("held");
    }
    session.id = "cs_test_demo";
    await orders.updateOne({ _id: id }, { $unset: { stripeSession: "", stripeTest: "" } });
    await expect(GET(request)).rejects.toThrow("/orders/" + id + "?lang=en&theme=dark");
    expect((await orders.findOne({ _id: id }))?.state).toBe("paid");
    expect((await orders.findOne({ _id: id }))?.stripeTest).toBe(true);
    expect((await inventory.findOne({ _id: id }))?.held).toBe(0);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await inventory.deleteOne({ _id: id });
    await orders.deleteOne({ _id: id });
  }
});

test("a late checkout may reopen a saved session but cannot create another", async () => {
  const { checkoutMode } = await import("../lib/hold-duration.ts");
  const created = new Date("2026-12-10T00:00:00Z");
  const at = (minutes: number) => created.getTime() + minutes * 60000;
  expect(checkoutMode(created, false, at(14))).toBe("create");
  expect(checkoutMode(created, false, at(16))).toBe("wait");
  expect(checkoutMode(created, true, at(16))).toBe("reopen");
  expect(checkoutMode(created, true, at(45))).toBe("wait");
});
