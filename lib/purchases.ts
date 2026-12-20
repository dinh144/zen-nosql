import { carts, orders, sellers, inventory, products, noVectors } from "./db.ts";
import type { Line, Order } from "./model.ts";
import { buyerReceiptInput, requoteInput } from "./forms/commerce.ts";
import { seedPortrait } from "./portraits.ts";
import { validSku } from "./model.ts";

export async function addLine(buyer: string, sku: string) {
  if (!validSku(sku)) return false;
  const product = await products.findOne({ "variants.sku": sku }, { projection: noVectors });
  const offer = product?.variants.find(variant => variant.sku === sku);
  if (!product || !offer) return false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const cart = await carts.findOne({ _id: buyer });
    const lines = cart?.lines ?? [];
    const existing = lines.find(line => line.sku === sku);
    if (!existing && lines.length >= 50) return false;
    const quantity = (existing?.qty ?? 0) + 1;
    if (!await inventory.findOne({ _id: sku, available: { $gte: quantity } })) return false;
    const line = { ...offer, qty: quantity, name: product.name, category: product.category,
      image: product.images[0], seller: product.seller };
    const updated = existing ? lines.map(item => item.sku === sku ? line : item) : [...lines, line];
    const revision = crypto.randomUUID();
    if (cart) {
      if ((await carts.updateOne({ _id: buyer, revision: cart.revision }, { $set: { lines: updated, revision } })).modifiedCount) return true;
    } else {
      try { await carts.insertOne({ _id: buyer, revision, lines: updated }); return true; }
      catch (error) { if ((error as { code?: number }).code !== 11000) throw error; }
    }
  }
  return false;
}

export async function portraitThumbnails<T extends Pick<Line, "sku" | "category" | "image">>(lines: T[]) {
  const legacy = lines.filter(line => /^G\d{1,4}(?:-L)?$/.test(line.sku) &&
    /^\/(?:item-\d+|category-[a-z]+|desk)\.webp$/.test(line.image));
  if (!legacy.length) return lines;
  const matches = await products.find({ "variants.sku": { $in: legacy.map(line => line.sku) } },
    { projection: { attributes: 1, category: 1, images: 1, variants: 1 }, maxTimeMS: 2000 }).toArray().catch(() => []);
  const thumbnails = new Map(matches.flatMap(product => {
    const mapped = seedPortrait(product);
    if (!mapped || product.images.length !== 1 ||
        ![mapped.image, mapped.previous].includes(product.images[0])) return [];
    return product.variants.map(({ sku }) => [sku, { ...mapped, category: product.category }] as const);
  }));
  return lines.map(line => {
    const thumb = thumbnails.get(line.sku);
    return thumb?.category === line.category && (line.image === thumb.previous ||
      (line.image === "/desk.webp" && thumb.previous.startsWith("/category-")))
      ? { ...line, image: thumb.image } : line;
  });
}

export async function cartFor(buyer: string) {
  const cart = await carts.findOne({ _id: buyer }, { projection: { revision: 1, lines: 1, _id: 0 } });
  return cart && { ...cart, lines: await portraitThumbnails(cart.lines) };
}

export async function receiptFor(buyer: string, id: string) {
  if (!buyerReceiptInput().safeParse(id).success) return null;
  const order = await orders.findOne<Pick<Order, "_id" | "state" | "created" | "lines" | "total" | "stripeStarted"> & { hasSession: boolean }>({ _id: id, buyer }, {
    projection: { _id: 1, state: 1, created: 1, lines: 1, total: 1, stripeStarted: 1, hasSession: { $eq: [{ $type: "$stripeSession" }, "string"] } },
  });
  return order && { ...order, lines: await portraitThumbnails(order.lines) };
}

export async function linesByShop(lines: Line[]) {
  const groups = Map.groupBy(lines, (line) => line.seller);
  const shops = await sellers.find({ _id: { $in: [...groups.keys()] } }).toArray();
  return [...groups].map(([id, items]) => ({
    name: shops.find((shop) => shop._id === id)?.name, items,
  }));
}

export async function availability(lines: Line[]) {
  const rows = await inventory.find(
    { _id: { $in: lines.map((line) => line.sku) } },
    { projection: { available: 1 } },
  ).toArray();
  return new Map(rows.map(({ _id, available }) => [_id, available]));
}

export async function cartStock(lines: Line[]) {
  const [stock, catalogue] = await Promise.all([
    availability(lines),
    products.find({ "variants.sku": { $in: lines.map((line) => line.sku) } },
      { projection: { variants: 1 } }).toArray(),
  ]);
  const offered = new Set(catalogue.flatMap((product) => product.variants.map((v) => v.sku)));
  for (const sku of stock.keys()) if (!offered.has(sku)) stock.delete(sku);
  return stock;
}

// A Studio replacement or checkout invalidates every outstanding line edit.
export async function requote(buyer: string, revision: string, sku: string, quantity: string) {
  if (!requoteInput().safeParse({ revision, sku, quantity }).success) return false;
  const filter = { _id: buyer, revision };
  const cart = await carts.findOne(filter);
  if (!cart?.lines.some((line) => line.sku === sku)) return false;
  const lines = cart.lines.filter((line) => line.sku !== sku || quantity !== "0");
  if (!lines.length) return (await carts.deleteOne(filter)).deletedCount === 1;
  const [stock, catalogue] = await Promise.all([
    availability(lines),
    products.find({ "variants.sku": { $in: lines.map((line) => line.sku) } },
      { projection: noVectors }).toArray(),
  ]);
  let total = 0;
  for (const line of lines) {
    const product = catalogue.find((p) => p.variants.some((v) => v.sku === line.sku));
    const offer = product?.variants.find((v) => v.sku === line.sku);
    if (!product || !offer) {
      if (quantity === "0") continue;
      return false;
    }
    const qty = line.sku === sku ? Number(quantity) : line.qty;
    total += qty * offer.price;
    if (!Number.isSafeInteger(total) || (quantity !== "0" && qty > (stock.get(line.sku) ?? 0))) return false;
    Object.assign(line, { qty, price: offer.price, seller: product.seller,
      name: product.name, category: product.category, image: product.images[0] });
  }
  const result = await carts.updateOne(filter, { $set: { revision: crypto.randomUUID(), lines } });
  return result.modifiedCount === 1;
}

export function recentOrders(buyer: string) {
  return orders.find<{
    _id: string; state: Order["state"]; created: Date; total: number; quantity: number; image: string;
  }>({ buyer }, {
    projection: { _id: 1, state: 1, created: 1, total: 1, quantity: { $sum: "$lines.qty" }, image: { $first: "$lines.image" } },
  }).sort({ created: -1 }).limit(10);
}
