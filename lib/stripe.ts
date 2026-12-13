import type { Order } from "./model.ts";
import { orders } from "./db.ts";
import { settle } from "./checkout.ts";
const secret = process.env.STRIPE_SECRET_KEY;
export const stripeReady = !!secret?.startsWith("sk_test_");
const api = "https://api.stripe.com/v1/checkout/sessions";
const origin = process.env.APP_URL ?? "http://localhost:3000";
export async function stripeSession(order: Order) {
  if (!stripeReady || order.state !== "held") return null;
  const body = new URLSearchParams({
    mode: "payment",
    client_reference_id: order._id,
    success_url: origin + "/paid?id={CHECKOUT_SESSION_ID}",
    cancel_url: origin,
    "payment_method_types[0]": "card",
  });
  order.lines.forEach((l, i) => {
    const key = "line_items[" + i + "]";
    body.set(key + "[quantity]", String(l.qty));
    body.set(key + "[price_data][currency]", "vnd");
    body.set(key + "[price_data][unit_amount]", String(l.price));
    body.set(key + "[price_data][product_data][name]", l.name);
  });
  const res = await fetch(api, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + secret,
      "Idempotency-Key": order._id,
    },
    body,
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.livemode === false &&
    data.status === "open" &&
    typeof data.url === "string" &&
    data.url.startsWith("https://checkout.stripe.com/")
    ? (data.url as string)
    : null;
}
export async function verifyPayment(buyer: string, id: string) {
  if (!stripeReady || !/^cs_test_[\w]+$/.test(id)) return null;
  const res = await fetch(api + "/" + id, {
    headers: { Authorization: "Bearer " + secret },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (
    data.livemode !== false ||
    data.payment_status !== "paid" ||
    data.currency !== "vnd" ||
    typeof data.client_reference_id !== "string"
  )
    return null;
  const order = await orders.findOne({
    _id: data.client_reference_id,
    buyer,
    total: data.amount_total,
  });
  return order ? settle(buyer, order._id, "paid") : null;
}
