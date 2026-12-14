import { orders, usage, products, sellers, inventory } from "./db.ts";
import type { AiOperation, Category, Order } from "./model.ts";
import { portraitThumbnails } from "./purchases.ts";
const day = {
  $dateToString: {
    format: "%Y-%m-%d",
    date: "$created",
    timezone: "Asia/Ho_Chi_Minh",
  },
};
type Metrics = {
  daily: { _id: string; count: number; held: number; amount: number; reserved: number }[];
  shops: { _id: string; amount: number }[];
  top: {
    _id: string;
    count: number;
    name: string;
    category: Category;
    image: string;
  }[];
};
export async function adminReport(now = new Date()) {
  const today = new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  const end = new Date(today + "T00:00:00+07:00").getTime();
  const start = new Date(end - 6 * 86400000);
  const paid = { $in: ["$state", ["paid", "shipped"]] };
  const deadline = { maxTimeMS: 5000 };
  const [metrics, costs] = await Promise.all([
    orders
      .aggregate<Metrics>([
        {
          $match: {
            created: { $gte: start, $lte: now },
            state: { $in: ["paid", "shipped", "held"] },
          },
        },
        {
          $facet: {
            daily: [{ $group: {
              _id: day,
              count: { $sum: { $cond: [paid, 1, 0] } },
              held: { $sum: { $cond: [paid, 0, 1] } },
              amount: { $sum: { $cond: [paid, "$total", 0] } },
              reserved: { $sum: { $cond: [paid, 0, "$total"] } },
            } }],
            shops: [
              { $match: { state: { $ne: "held" } } },
              { $unwind: "$lines" },
              {
                $group: {
                  _id: "$lines.seller",
                  amount: {
                    $sum: { $multiply: ["$lines.price", "$lines.qty"] },
                  },
                },
              },
              { $sort: { amount: -1 } },
              { $limit: 5 },
            ],
            top: [
              { $match: { state: { $ne: "held" } } },
              { $unwind: "$lines" },
              {
                $group: {
                  _id: "$lines.sku",
                  count: { $sum: "$lines.qty" },
                  name: { $first: "$lines.name" },
                  category: { $first: "$lines.category" },
                  image: { $first: "$lines.image" },
                },
              },
              { $sort: { count: -1, _id: 1 } },
              { $limit: 5 },
            ],
          },
        },
      ], deadline)
      .next(),
    usage
      .aggregate<{
        _id: { day: string; model: string; operation: AiOperation };
        cost: number;
        count: number;
      }>([
        { $match: { created: { $gte: start, $lte: now } } },
        {
          $group: {
            _id: { day, model: "$model", operation: { $ifNull: ["$operation", "photo"] } },
            cost: { $sum: "$costUSD" },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.day": -1 } },
      ], deadline)
      .toArray(),
  ]);
  const [names, top] = await Promise.all([
    sellers.find({ _id: { $in: metrics?.shops.map((s) => s._id) ?? [] } }, deadline).toArray(),
    portraitThumbnails((metrics?.top ?? []).map(row => ({ ...row, sku: row._id }))),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start.getTime() + 7 * 3600000 + i * 86400000)
      .toISOString()
      .slice(0, 10);
    const row = metrics?.daily.find((d) => d._id === date);
    return {
      date, count: row?.count ?? 0, held: row?.held ?? 0,
      amount: row?.amount ?? 0, reserved: row?.reserved ?? 0,
    };
  });
  return {
    kind: "admin" as const,
    now,
    days,
    top,
    shops: (metrics?.shops ?? []).map((shop) => ({
      ...shop,
      name: names.find((n) => n._id === shop._id)?.name ?? shop._id,
    })),
    costs,
  };
}
export async function sellerInventory(id: string, page = 0, sku?: string) {
  const filter = sku ? { seller: id, "variants.sku": sku } : { seller: id };
  const [seller, productsPage, count] = await Promise.all([
    sellers.findOne({ _id: id }),
    products.find(filter, { projection: { embedding: 0 } })
      .sort({ _id: 1 }).skip(page * 10).limit(10).toArray(),
    products.countDocuments(filter),
  ]);
  const stock = await inventory.find({
    _id: { $in: productsPage.flatMap((p) => p.variants.map((v) => v.sku)) },
  }).toArray();
  const bySku = new Map(stock.map((item) => [item._id, item]));
  const rows = productsPage.map((p) => {
    const variants = p.variants.filter((v) => !sku || v.sku === sku)
      .map((v) => ({ ...v, stock: bySku.get(v.sku) }));
    return {
      ...p, variants,
      available: variants.reduce((n, v) => n + (v.stock?.available ?? 0), 0),
    };
  });
  return { name: seller?.name, page, count, rows };
}

export function sellerOrders(id: string) {
  return orders.find<Pick<Order, "_id" | "created" | "state" | "lines">>(
    { "lines.seller": id },
    { projection: {
      _id: 1, created: 1, state: 1,
      lines: { $filter: {
        input: "$lines", as: "line",
        cond: { $eq: ["$$line.seller", { $literal: id }] },
      } },
    } },
  ).sort({ created: -1 }).limit(10);
}

export async function sellerReport(id: string, page = 0) {
  const [catalogue, sales] = await Promise.all([
    sellerInventory(id, page),
    sellerOrders(id).toArray(),
  ]);
  return { kind: "seller" as const, ...catalogue, sales };
}
export type Report = Awaited<
  ReturnType<typeof adminReport | typeof sellerReport>
>;
