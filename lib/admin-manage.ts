import type { Filter } from "mongodb";
import { z } from "zod";
import { settle } from "./checkout.ts";
import { client, noVectors, inventory, orders, products, sellers, users } from "./db.ts";
import { authInput } from "./forms/commerce.ts";
import { formFields, sku, trimmedText } from "./forms/fields.ts";
import type { Order, Product, User } from "./model.ts";
import { passwordHash } from "./password.ts";

export const manageSections = ["users", "products", "orders", "shops"] as const;
export type ManageSection = (typeof manageSections)[number];
export const orderStates = ["held", "paid", "shipped", "cancelled", "expired"] as const;
export const managePageSize = 10;

const text = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 128) : "";
const prefix = (value: string) => ({ $regex: "^" + value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") });
const shopName = (id: string) => "Cửa hàng " + id.slice(0, 8);

async function page<T extends { _id: string }>(rows: Promise<T[]>, count: Promise<number>) {
  const [list, total] = await Promise.all([rows, count]);
  return { rows: list, total };
}

export function listUsers(query: unknown, at: number, role?: unknown) {
  const q = text(query);
  const filter: Filter<User> = {
    ...(q && { $or: [{ _id: q }, { email: prefix(q.toLowerCase()) }] }),
    ...((role === "buyer" || role === "seller" || role === "admin") && { role }),
  };
  return page(users.find(filter, { projection: { email: 1, role: 1, expires: 1 } }).sort({ _id: 1 })
    .skip(at * managePageSize).limit(managePageSize).toArray(), users.countDocuments(filter));
}

export async function listProducts(query: unknown, at: number, seller?: unknown) {
  const q = text(query), shop = text(seller);
  const filter: Filter<Product> = { ...(q && { $or: [{ "variants.sku": q }, { name: q }] }), ...(shop && { seller: shop }) };
  const found = await page(products.find(filter, { projection: noVectors }).sort({ _id: 1 })
    .skip(at * managePageSize).limit(managePageSize).toArray(), products.countDocuments(filter));
  const stock = await inventory.find({ _id: { $in: found.rows.flatMap(row => row.variants.map(v => v.sku)) } }).toArray();
  return { ...found, stock: new Map(stock.map(row => [row._id, row])) };
}

export function listOrders(query: unknown, at: number, state?: unknown) {
  const q = text(query);
  const known = orderStates.find(value => value === state);
  const filter: Filter<Order> = { ...(q && { $or: [{ _id: prefix(q.replace(/^#/, "")) }, { buyer: q }] }), ...(known && { state: known }) };
  return page(orders.find(filter, { projection: { stripeSession: 0 } }).sort({ created: -1, _id: -1 })
    .skip(at * managePageSize).limit(managePageSize).toArray(), orders.countDocuments(filter));
}

export async function listShops(query: unknown, at: number) {
  const q = text(query);
  const filter = q ? { $or: [{ _id: q }, { name: prefix(q) }] } : {};
  const found = await page(sellers.find(filter).sort({ _id: 1 }).skip(at * managePageSize).limit(managePageSize).toArray(),
    sellers.countDocuments(filter));
  const counts = await products.aggregate<{ _id: string; n: number }>([
    { $match: { seller: { $in: found.rows.map(row => row._id) } } }, { $group: { _id: "$seller", n: { $sum: 1 } } },
  ]).toArray();
  return { ...found, counts: new Map(counts.map(row => [row._id, row.n])) };
}

export const allShops = () => sellers.find().sort({ name: 1 }).limit(200).toArray();

const role = z.enum(["buyer", "seller"]);
const id = z.string().min(1).max(128);
// Admin accounts are never editable here, so an admin cannot lock out themselves or another admin.
const editable = { role: { $ne: "admin" as const } };

export async function manage(form: FormData): Promise<"done" | "invalid" | "conflict" | "duplicate" | "products" | "held"> {
  const fields = formFields(form, ["do", "id", "email", "password", "role", "name"]);
  if (fields.do === "create-user") {
    const parsed = authInput().safeParse({ ...fields, mode: "register" });
    const chosen = role.safeParse(fields.role);
    if (!parsed.success || !chosen.success) return "invalid";
    const _id = crypto.randomUUID();
    const hash = await passwordHash(parsed.data.password);
    try {
      await client.withSession(session => session.withTransaction(async () => {
        await users.insertOne({ _id, email: parsed.data.email, role: chosen.data, hash }, { session });
        if (chosen.data === "seller") await sellers.insertOne({ _id, name: shopName(_id) }, { session });
      }));
      return "done";
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return "duplicate";
      throw error;
    }
  }
  const target = id.safeParse(fields.id);
  if (!target.success) return "invalid";
  const _id = target.data;

  switch (fields.do) {
    case "set-role": {
      const chosen = role.safeParse(fields.role);
      if (!chosen.success) return "invalid";
      return client.withSession(session => session.withTransaction(async () => {
        if (chosen.data === "buyer" && await products.findOne({ seller: _id }, { session, projection: { _id: 1 } })) return "products";
        // Changing the role also ends the session, so open pages cannot keep the old access.
        const result = await users.updateOne({ _id, ...editable }, { $set: { role: chosen.data }, $unset: { session: "", expires: "" } }, { session });
        if (!result.matchedCount) return "conflict";
        if (chosen.data === "seller") await sellers.updateOne({ _id }, { $setOnInsert: { name: shopName(_id) } }, { session, upsert: true });
        else await sellers.deleteOne({ _id }, { session });
        return "done";
      }));
    }
    case "end-session": {
      const result = await users.updateOne({ _id, ...editable }, { $unset: { session: "", expires: "" } });
      return result.matchedCount ? "done" : "conflict";
    }
    case "delete-user":
      return client.withSession(session => session.withTransaction(async () => {
        if (await products.findOne({ seller: _id }, { session, projection: { _id: 1 } })) return "products";
        if (await orders.findOne({ buyer: _id, state: "held" }, { session, projection: { _id: 1 } })) return "held";
        const result = await users.deleteOne({ _id, ...editable }, { session });
        if (!result.deletedCount) return "conflict";
        await sellers.deleteOne({ _id }, { session });
        return "done";
      }));
    case "rename-shop": {
      const name = trimmedText(60, "name").safeParse(fields.name);
      if (!name.success) return "invalid";
      // shortcut: product descriptions keep the old shop name until each product is saved again.
      const result = await sellers.updateOne({ _id }, { $set: { name: name.data } });
      return result.matchedCount ? "done" : "conflict";
    }
    case "ship-order": {
      const result = await orders.updateOne({ _id, state: "paid" }, { $set: { state: "shipped" } });
      return result.modifiedCount ? "done" : "conflict";
    }
    case "pay-order": {
      // Cash on delivery. An order that already opened Stripe must be settled by Stripe.
      const order = await orders.findOne({ _id, state: "held", stripeStarted: { $ne: true }, stripeSession: { $exists: false } }, { projection: { buyer: 1 } });
      if (!order) return "conflict";
      return (await settle(order.buyer, _id, "paid"))?.state === "paid" ? "done" : "conflict";
    }
    case "cancel-order": {
      const order = await orders.findOne({ _id, state: "held" }, { projection: { buyer: 1 } });
      if (!order) return "conflict";
      // settle() refuses orders that already started a Stripe payment and returns the reserved stock.
      return (await settle(order.buyer, _id, "cancelled"))?.state === "cancelled" ? "done" : "conflict";
    }
    default: return "invalid";
  }
}

// Sellers act on their own shop. An admin acts for the shop that owns the product.
export async function productOwner(form: FormData) {
  const fields = formFields(form, ["id", "sku", "seller"]);
  if (typeof fields.seller === "string") return fields.seller;
  const code = sku("sku").safeParse(fields.sku);
  const filter = code.success ? { "variants.sku": code.data } : typeof fields.id === "string" ? { _id: fields.id } : null;
  return filter && (await products.findOne(filter, { projection: { seller: 1 } }))?.seller;
}
