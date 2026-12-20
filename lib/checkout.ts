import { adjustStock } from "./stock.ts";
import { client, products, carts, inventory, orders, noVectors } from "./db.ts";
import type { Variant, Line, Order } from "./model.ts";
import { addSetInput } from "./forms/commerce.ts";
import { totalPrice } from "./match.ts";

export async function addSet(buyer: string, items: Variant[]) {
  const parsed = addSetInput().safeParse(items);
  if (!parsed.success) return null;
  const lines: Line[] = [];
  for (const v of parsed.data) {
    const p = await products.findOne(
      { "variants.sku": v.sku },
      { projection: noVectors },
    );
    const offer = p?.variants.find((o) => o.sku === v.sku);
    if (!p || !offer || offer.price !== v.price) return null;
    const same = lines.find((l) => l.sku === v.sku);
    if (same) same.qty++;
    else
      lines.push({
        ...offer,
        qty: 1,
        name: p.name,
        category: p.category,
        image: p.images[0],
        seller: p.seller,
      });
  }
  for (const line of lines)
    if (
      !(await inventory.findOne({
        _id: line.sku,
        available: { $gte: line.qty },
      }))
    )
      return null;
  const cart = { _id: buyer, revision: crypto.randomUUID(), lines };
  await carts.replaceOne({ _id: buyer }, cart, { upsert: true });
  return cart;
}

export class Conflict extends Error {}
import { holdDuration } from "./hold-duration.ts";
export { holdDuration } from "./hold-duration.ts";
export async function holdUnits(sku: string, qty: number, session: import("mongodb").ClientSession) {
  const result = await adjustStock({ _id: sku, available: { $gte: qty } }, -qty, qty, session);
  if (!result.matchedCount) throw new Conflict();
}

export async function reserve(buyer: string, revision: string) {
  return client.withSession((session) =>
    session.withTransaction(async () => {
      const prior = await orders.findOne({ _id: revision, buyer }, { session });
      if (prior) return prior;
      const cart = await carts.findOneAndDelete(
        { _id: buyer, revision },
        { session },
      );
      if (!cart) throw new Conflict();
      for (const { sku, price, qty } of cart.lines) {
        if (
          !(await products.findOne(
            { variants: { $elemMatch: { sku, price } } },
            { session, projection: { _id: 1 } },
          ))
        )
          throw new Conflict();
        await holdUnits(sku, qty, session);
      }
      const order: Order = {
        _id: revision,
        buyer,
        state: "held",
        created: new Date(),
        stripeStarted: false,
        lines: cart.lines,
        total: totalPrice(cart.lines),
      };
      await orders.insertOne(order, { session });
      return order;
    }),
  );
}

export async function settle(
  buyer: string,
  id: string,
  state: "paid" | "cancelled" | "expired",
  now = new Date(),
  observed?: Pick<Order, "stripeStarted" | "stripeSession">,
) {
  return client.withSession((session) =>
    session.withTransaction(async () => {
      const order = await orders.findOneAndUpdate(
        {
          _id: id,
          buyer,
          state: "held",
          ...(state === "cancelled" && !observed && {
            stripeStarted: { $ne: true }, stripeSession: { $exists: false }, stripeRecoveryAfter: { $exists: false },
          }),
          ...(state === "expired" && {
            created: { $lte: new Date(now.getTime() - holdDuration) },
          }),
          ...(state !== "paid" && observed && {
            stripeStarted: observed.stripeStarted ?? { $exists: false },
            stripeSession: observed.stripeSession ?? { $exists: false },
          }),
        },
        { $set: { state }, $unset: { stripeRecoveryAfter: "" } },
        { session, returnDocument: "after" },
      );
      if (!order) return orders.findOne({ _id: id, buyer }, { session });
      for (const line of order.lines) {
        const r = await adjustStock(
          { _id: line.sku, held: { $gte: line.qty } },
          state === "paid" ? 0 : line.qty, -line.qty, session,
        );
        if (!r.matchedCount) throw new Conflict();
      }
      return order;
    }),
  );
}
