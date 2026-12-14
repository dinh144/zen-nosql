import { orders, usage, products, sellers, inventory } from "./db.ts";
import type { UsageOperation, Category, Order } from "./model.ts";
import { portraitThumbnails } from "./purchases.ts";
const timezone = "Asia/Ho_Chi_Minh";
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
const day = {
  $dateToString: {
    format: "%Y-%m-%d",
    date: "$created",
    timezone,
  },
};
type Metrics = {
  tests: { count: number; amount: number }[];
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
export async function adminReport(now = new Date(), requestedEnd?: string, excludeTests = false) {
  const deadline = { maxTimeMS: 5000 };
  const today = localDate.format(now);
  const selected = typeof requestedEnd === "string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(requestedEnd)
    && requestedEnd <= today && Number.isFinite(Date.parse(requestedEnd))
    && new Date(requestedEnd).toISOString().slice(0, 10) === requestedEnd;
  const state = { $in: ["paid", "shipped", "held"] as Order["state"][] };
  const latest = selected ? null : await orders.findOne({ state: { $in: ["paid", "shipped"] }, created: { $lte: now } },
    { ...deadline, sort: { created: -1 }, projection: { _id: 0, created: 1 } });
  const end = selected ? requestedEnd : latest ? localDate.format(latest.created) : today;
  const midnight = Date.parse(end + "T00:00:00+07:00");
  const start = new Date(midnight - 6 * 86400000);
  const created = { $gte: start, $lte: new Date(Math.min(now.getTime(), midnight + 86400000 - 1)) };
  const paid = { $in: ["$state", ["paid", "shipped"]] };
  const salesFilter = excludeTests ? [{ $match: { $or: [{ state: "held" }, { stripeTest: { $ne: true } }] } }] : [];
  const [metrics, costs] = await Promise.all([
    orders
      .aggregate<Metrics>([
        { $match: { created, state } },
        {
          $facet: {
            tests: [
              { $match: { stripeTest: true, state: { $ne: "held" } } },
              { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$total" } } },
            ],
            daily: [...salesFilter, { $group: {
              _id: day,
              count: { $sum: { $cond: [paid, 1, 0] } },
              held: { $sum: { $cond: [paid, 0, 1] } },
              amount: { $sum: { $cond: [paid, "$total", 0] } },
              reserved: { $sum: { $cond: [paid, 0, "$total"] } },
            } }],
            shops: [
              ...salesFilter,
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
              ...salesFilter,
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
        _id: { day: string; model: string; operation: UsageOperation };
        cost: number;
        unmetered: number;
        count: number;
      }>([
        { $match: { created, model: { $ne: "quota" } } },
        {
          $group: {
            _id: { day, model: "$model", operation: { $ifNull: ["$operation", "photo"] } },
            unmetered: { $sum: { $cond: ["$unmetered", 1, 0] } },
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
    const date = localDate.format(start.getTime() + i * 86400000);
    const row = metrics?.daily.find((d) => d._id === date);
    return {
      date, count: row?.count ?? 0, held: row?.held ?? 0,
      amount: row?.amount ?? 0, reserved: row?.reserved ?? 0,
    };
  });
  return {
    kind: "admin" as const,
    now, today, end, selected, hasLatest: !!latest,
    tests: metrics?.tests[0] ?? { count: 0, amount: 0 },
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
  return orders.find<Pick<Order, "_id" | "created" | "state" | "lines" | "stripeTest">>(
    { "lines.seller": id },
    { projection: {
      _id: 1, created: 1, state: 1, stripeTest: 1,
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
