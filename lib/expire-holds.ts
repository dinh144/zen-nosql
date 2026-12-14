import { orders } from "./db.ts";
import { holdDuration, settle } from "./checkout.ts";
import { expiredStripeState, type RecoveryBudget } from "./stripe.ts";
import type { Order } from "./model.ts";

export async function expireHold(order: Order, now: Date, budget?: RecoveryBudget) {
  if (order.state !== "held" || now.getTime() - order.created.getTime() < holdDuration)
    return;
  const state = await expiredStripeState(order, budget);
  if (state) await settle(order.buyer, order._id, state, now, order);
}

// Rotate past stalled orders. The per-order provider cursor survives restarts.
let last: Pick<Order, "created" | "_id"> | undefined;
export async function expireHolds(now = new Date()) {
  const budget = { remaining: 12 };
  const due = await orders.find({
    state: "held", created: { $lte: new Date(now.getTime() - holdDuration) },
    ...(last && { $or: [{ created: { $gt: last.created } }, { created: last.created, _id: { $gt: last._id } }] }),
  }, { maxTimeMS: 5000 }).sort({ created: 1, _id: 1 }).limit(50).toArray();
  for (const order of due) {
    last = { created: order.created, _id: order._id };
    try {
      await expireHold(order, now, budget);
    } catch {
      console.error("Could not reconcile an expired checkout hold");
    }
    if (!budget.remaining) return;
  }
  if (due.length < 50) last = undefined;
}
