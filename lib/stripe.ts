import type { Order } from "./model.ts";
import { orders } from "./db.ts";
import { holdDuration, settle } from "./checkout.ts";

const secret = process.env.STRIPE_SECRET_KEY;
export const stripeReady = !!secret?.startsWith("sk_test_");
const api = "https://api.stripe.com/v1/checkout/sessions";
const origin = process.env.APP_URL ?? "http://localhost:3000";
const sessionId = /^cs_test_[\w]+$/;

type StripeSession = {
  id: string;
  url?: string;
  livemode: boolean;
  status: "open" | "complete" | "expired";
  payment_status: "paid" | "unpaid" | "no_payment_required";
  currency: string;
  amount_total: number;
  client_reference_id: string;
};

const checkoutUrl = (data: StripeSession) =>
  data.url?.startsWith("https://checkout.stripe.com/") ? data.url : null;

async function stripe<T>(suffix: string, init?: RequestInit): Promise<T> {
  const res = await fetch(api + suffix, {
    ...init,
    headers: {
      Authorization: "Bearer " + secret,
      "Stripe-Version": "2026-11-18.endive",
      ...init?.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error("Checkout session request failed");
  return res.json();
}

function matches(data: StripeSession, order: Order, requested = data.id) {
  return (
    data.livemode === false &&
    data.id === requested && sessionId.test(data.id) &&
    (!order.stripeSession || data.id === order.stripeSession) &&
    data.currency === "vnd" &&
    data.amount_total === order.total &&
    data.client_reference_id === order._id
  );
}

export async function stripeSession(order: Order) {
  if (!stripeReady || order.state !== "held") return null;
  const expiry = Math.floor((order.created.getTime() + holdDuration) / 1000);
  const now = Math.floor(Date.now() / 1000);
  if (expiry <= now) return null;
  if (order.stripeSession) {
    const data = await stripe<StripeSession>("/" + order.stripeSession);
    return matches(data, order) && data.status === "open" ? checkoutUrl(data) : null;
  }

  // Stripe requires the requested session expiry to be at least 30 minutes out.
  if (expiry < now + 31 * 60) return null;
  const mark = await orders.updateOne(
    { _id: order._id, buyer: order.buyer, state: "held" },
    { $set: { stripeStarted: true } },
  );
  if (!mark.matchedCount) return null;
  const body = new URLSearchParams({
    mode: "payment",
    locale: "en",
    client_reference_id: order._id,
    success_url: origin + "/paid?id={CHECKOUT_SESSION_ID}",
    cancel_url: origin + "/paid?cancel=" + encodeURIComponent(order._id),
    expires_at: String(expiry),
    "allowed_payment_method_types[0]": "card",
  });
  order.lines.forEach((l, i) => {
    const key = "line_items[" + i + "]";
    body.set(key + "[quantity]", String(l.qty));
    body.set(key + "[price_data][currency]", "vnd");
    body.set(key + "[price_data][unit_amount]", String(l.price));
    body.set(key + "[price_data][product_data][name]", l.name);
  });
  const data = await stripe<StripeSession>("", {
    method: "POST",
    headers: { "Idempotency-Key": order._id },
    body,
  });
  if (!matches(data, order) || data.status !== "open") return null;
  await orders.updateOne(
    { _id: order._id, buyer: order.buyer, state: "held" },
    { $set: { stripeSession: data.id } },
  );
  return checkoutUrl(data);
}

export async function verifyPayment(buyer: string, id: string) {
  if (!stripeReady || !sessionId.test(id)) return null;
  const data = await stripe<StripeSession>("/" + id);
  if (data.payment_status !== "paid") return null;
  const order = await orders.findOne({ _id: data.client_reference_id, buyer });
  return order && matches(data, order, id) ? settle(buyer, order._id, "paid") : null;
}

export async function expiredStripeState(order: Order): Promise<"paid" | "expired" | null> {
  if (!stripeReady) return order.stripeStarted || order.stripeSession ? null : "expired";
  if (order.stripeStarted === false && !order.stripeSession) return "expired";

  // Recover a session created before the process saved its id, including legacy orders.
  async function* sessions() {
    if (order.stripeSession) {
      yield await stripe<StripeSession>("/" + order.stripeSession);
      return;
    }
    const query = new URLSearchParams({
      "created[gte]": String(Math.floor(order.created.getTime() / 1000)),
      limit: "100",
    });
    while (true) {
      const page = await stripe<{ data: StripeSession[]; has_more: boolean }>("?" + query);
      yield* page.data.filter((s) => s.client_reference_id === order._id);
      if (!page.has_more) return;
      query.set("starting_after", page.data.at(-1)!.id);
    }
  }

  let pending = false;
  for await (let data of sessions()) {
    if (!matches(data, order)) return null;
    if (data.payment_status === "paid") return "paid";
    if (data.status === "open")
      data = await stripe<StripeSession>("/" + data.id + "/expire", { method: "POST" });
    if (!matches(data, order)) return null;
    if (data.payment_status === "paid") return "paid";
    pending ||= data.status !== "expired";
  }
  return pending ? null : "expired";
}

export async function reconcileStripeEvent(type: string, id: string) {
  if (!sessionId.test(id) ||
    (type !== "checkout.session.completed" && type !== "checkout.session.expired"))
    return;
  if (!stripeReady) throw new Error("Stripe reconciliation is unavailable");
  const data = await stripe<StripeSession>("/" + id);
  const order = await orders.findOne({ _id: data.client_reference_id });
  if (!order || !matches(data, order, id))
    return;
  if (type === "checkout.session.completed" && data.payment_status === "paid") {
    await settle(order.buyer, order._id, "paid");
  } else if (type === "checkout.session.expired" && data.status === "expired") {
    await settle(order.buyer, order._id, "expired");
  }
}
