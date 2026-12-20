import type { Order } from "./model.ts";
import { orders } from "./db.ts";
import { checkoutMode } from "./hold-duration.ts";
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

// Recover the mode for legacy sessions and callbacks that beat the creation write.
async function verifySession(data: StripeSession, order: Order, requested = data.id) {
  if (!matches(data, order, requested)) return false;
  if (order.stripeTest === undefined) {
    await orders.updateOne(
      { _id: order._id, buyer: order.buyer, stripeTest: { $exists: false } },
      { $set: { stripeTest: !data.livemode } },
    );
  }
  return true;
}

export async function stripeSession(order: Order) {
  if (!stripeReady || order.state !== "held") return null;
  const expiry = Math.floor((order.created.getTime() + holdDuration) / 1000);
  if (checkoutMode(order.created, !!order.stripeSession) === "wait") return null;
  if (order.stripeSession) {
    const data = await stripe<StripeSession>("/" + order.stripeSession);
    return await verifySession(data, order) && data.status === "open" ? checkoutUrl(data) : null;
  }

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
    { $set: { stripeSession: data.id, stripeTest: !data.livemode }, $unset: { stripeRecoveryAfter: "" } },
  );
  return checkoutUrl(data);
}

export async function verifyPayment(buyer: string, id: string) {
  if (!stripeReady || !sessionId.test(id)) return null;
  const data = await stripe<StripeSession>("/" + id);
  if (data.payment_status !== "paid") return null;
  const order = await orders.findOne({ _id: data.client_reference_id, buyer });
  return order && await verifySession(data, order, id) ? settle(buyer, order._id, "paid") : null;
}

export type RecoveryBudget = { remaining: number };

export async function expiredStripeState(
  order: Order, budget: RecoveryBudget = { remaining: 4 },
): Promise<"paid" | "expired" | null> {
  if (order.stripeStarted === false && !order.stripeSession && !order.stripeRecoveryAfter) return "expired";
  if (!stripeReady || budget.remaining <= 0) return null;

  let calls = 0;
  async function request<T>(suffix: string, init?: RequestInit) {
    if (calls >= 4 || budget.remaining <= 0) return null;
    calls++;
    budget.remaining--;
    return stripe<T>(suffix, init);
  }
  async function resolve(session: StripeSession) {
    if (!await verifySession(session, order)) return null;
    if (session.payment_status === "paid") return "paid";
    if (session.status === "open") {
      const path = "/" + session.id;
      const closed = await request<StripeSession>(path + "/expire", { method: "POST" })
        .catch(() => request<StripeSession>(path));
      if (!closed || !matches(closed, order, session.id)) return null;
      if (closed.payment_status === "paid") return "paid";
      session = closed;
    }
    return session.status === "expired" && session.payment_status === "unpaid" ? "expired" : null;
  }

  if (order.stripeSession) {
    if (!sessionId.test(order.stripeSession)) return null;
    const session = await request<StripeSession>("/" + order.stripeSession);
    return session && resolve(session);
  }

  // All checkout attempts use this fixed expiry. After it passes the window
  // cannot grow. Checkpoint only pages whose matches are conclusively unpaid.
  const query = new URLSearchParams({
    "created[gte]": String(Math.floor(order.created.getTime() / 1000)),
    "created[lte]": String(Math.floor((order.created.getTime() + holdDuration) / 1000)),
    limit: "100",
  });
  let cursor = order.stripeRecoveryAfter;
  if (cursor !== undefined && !sessionId.test(cursor)) return null;
  while (calls < 4 && budget.remaining > 0) {
    if (cursor) query.set("starting_after", cursor);
    const page = await request<{ data: StripeSession[]; has_more: boolean }>("?" + query);
    if (!page || !Array.isArray(page.data) || typeof page.has_more !== "boolean" ||
        page.data.length > 100 || (page.has_more && !page.data.length)) return null;
    for (const session of page.data) {
      if (!sessionId.test(session?.id) || session.id === cursor ||
          (session.client_reference_id !== null && typeof session.client_reference_id !== "string")) return null;
      if (session.client_reference_id !== order._id) continue;
      const outcome = await resolve(session);
      if (outcome !== "expired") return outcome;
    }
    if (!page.has_more) return "expired";
    const after = page.data.at(-1)!.id;
    const checkpoint = await orders.updateOne({
      _id: order._id, buyer: order.buyer, state: "held", stripeSession: { $exists: false },
      stripeRecoveryAfter: cursor ?? { $exists: false },
    }, { $set: { stripeRecoveryAfter: after } });
    if (!checkpoint.matchedCount) return null;
    cursor = after;
  }
  return null;
}

export async function reconcileStripeEvent(type: string, id: string) {
  if (!sessionId.test(id) ||
    (type !== "checkout.session.completed" && type !== "checkout.session.expired"))
    return;
  if (!stripeReady) throw new Error("Stripe reconciliation is unavailable");
  const data = await stripe<StripeSession>("/" + id);
  const order = await orders.findOne({ _id: data.client_reference_id });
  if (!order || !await verifySession(data, order, id))
    return;
  if (type === "checkout.session.completed" && data.payment_status === "paid") {
    await settle(order.buyer, order._id, "paid");
  } else if (type === "checkout.session.expired" && order.stripeSession === id &&
      data.status === "expired" && data.payment_status === "unpaid") {
    await settle(order.buyer, order._id, "expired", new Date(), order);
  }
}
