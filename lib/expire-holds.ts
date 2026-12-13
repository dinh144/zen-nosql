import { orders } from "./db.ts";
import { holdDuration, settle } from "./checkout.ts";
import { expiredStripeState } from "./stripe.ts";

export async function expireHolds(now = new Date()) {
  const due = orders
    .find({ state: "held", created: { $lte: new Date(now.getTime() - holdDuration) } })
    .sort({ created: 1 });
  for await (const order of due) {
    try {
      const state = await expiredStripeState(order);
      if (state) await settle(order.buyer, order._id, state, now);
    } catch {
      // Leave the hold available for the next pass when reconciliation is inconclusive.
      console.error("Could not reconcile an expired checkout hold");
    }
  }
}
