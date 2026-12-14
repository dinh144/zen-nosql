import type { Filter } from "mongodb";
import { orders } from "./db.ts";
import type { Order } from "./model.ts";

const pageSize = 10;

function sellerOrderQuery(seller: string, filter: Filter<Order> = {}) {
  return orders.find<Pick<Order, "_id" | "created" | "state" | "lines" | "stripeTest">>(
    { ...filter, "lines.seller": seller },
    { maxTimeMS: 5000, projection: {
      _id: 1, created: 1, state: 1, stripeTest: 1,
      lines: { $filter: {
        input: "$lines", as: "line",
        cond: { $eq: ["$$line.seller", { $literal: seller }] },
      } },
    } },
  );
}

export function sellerOrders(seller: string) {
  return sellerOrderQuery(seller).sort({ created: -1 }).limit(pageSize);
}

export function sellerReceipt(seller: string, receipt: string) {
  return sellerOrderQuery(seller, { _id: receipt }).limit(1);
}

export function parseOrderCursor(value?: string) {
  if (!value || value.length > 154) return;
  const split = value.indexOf("~");
  const id = value.slice(split + 1);
  const created = new Date(value.slice(0, split));
  if (split !== 24 || !id || !Number.isFinite(created.getTime()) || created.toISOString() !== value.slice(0, split)) return;
  return { created, id };
}

export function sellerOrderCursor(seller: string, after?: string) {
  const boundary = parseOrderCursor(after);
  return sellerOrderQuery(seller, boundary ? { $or: [
    { created: boundary.created, _id: { $lt: boundary.id } },
    { created: { $lt: boundary.created } },
  ] } : {}).sort({ created: -1, _id: -1 }).limit(pageSize + 1);
}

export async function sellerOrderPage(seller: string, after?: string) {
  const rows = await sellerOrderCursor(seller, after).toArray();
  const hasNext = rows.length > pageSize;
  if (hasNext) rows.pop();
  const last = rows.at(-1);
  return { rows, next: hasNext && last ? last.created.toISOString() + "~" + last._id : undefined };
}
