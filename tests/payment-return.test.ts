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
      _id: id, buyer, created: new Date(), state: "held", total: 100, stripeSession: session.id,
      lines: [{ name: "Fixture", image: "/item-0.webp", sku: id, category: "lamp", seller: "U1", qty: 1, price: 100 }],
    });
    await inventory.insertOne({ _id: id, available: 0, held: 1 });
    await expect(GET(request)).rejects.toThrow("payment=unverified");
    expect((await orders.findOne({ _id: id }))?.state).toBe("held");
    session.amount_total = 100;
    await expect(GET(request)).rejects.toThrow("/orders/" + id + "?lang=en&theme=dark");
    expect((await orders.findOne({ _id: id }))?.state).toBe("paid");
    expect((await inventory.findOne({ _id: id }))?.held).toBe(0);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await inventory.deleteOne({ _id: id });
    await orders.deleteOne({ _id: id });
  }
});
