import { orders, usage, products, sellers, inventory } from "./db.ts";
import type { AiOperation, Category, Order } from "./model.ts";
const day = {
  $dateToString: {
    format: "%Y-%m-%d",
    date: "$created",
    timezone: "Asia/Ho_Chi_Minh",
  },
};
type Metrics = {
  daily: { _id: string; count: number }[];
  shops: { _id: string; amount: number }[];
  top: {
    _id: string;
    count: number;
    name: string;
    category: Category;
    image: string;
  }[];
};
export async function adminReport() {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const end = new Date(today + "T00:00:00+07:00").getTime();
  const start = new Date(end - 6 * 86400000);
  const [metrics, costs, names] = await Promise.all([
    orders
      .aggregate<Metrics>([
        {
          $match: {
            created: { $gte: start },
            state: { $in: ["paid", "shipped"] },
          },
        },
        {
          $facet: {
            daily: [{ $group: { _id: day, count: { $sum: 1 } } }],
            shops: [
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
      ])
      .next(),
    usage
      .aggregate<{
        _id: { day: string; model: string; operation: AiOperation };
        cost: number;
        count: number;
      }>([
        { $match: { created: { $gte: start } } },
        {
          $group: {
            _id: { day, model: "$model", operation: { $ifNull: ["$operation", "photo"] } },
            cost: { $sum: "$costUSD" },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.day": -1 } },
      ])
      .toArray(),
    sellers.find().toArray(),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start.getTime() + 7 * 3600000 + i * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      date,
      count: metrics?.daily.find((d) => d._id === date)?.count ?? 0,
    };
  });
  return {
    kind: "admin" as const,
    days,
    top: metrics?.top ?? [],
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
