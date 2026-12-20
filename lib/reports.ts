import { adminWeekInput } from "./forms/queries.ts";
import { sellerOrders } from "./seller-orders.ts";
export { sellerOrders } from "./seller-orders.ts";
import { orders, usage, products, sellers, inventory, noVectors } from "./db.ts";
import type { UsageOperation, Category, Order } from "./model.ts";
import { portraitThumbnails } from "./purchases.ts";
const timezone = "Asia/Ho_Chi_Minh";
const dayMs = 86400000;
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
const day = {
  $dateToString: {
    format: "%Y-%m-%d",
    date: "$created",
    timezone,
  },
};
type DailySales = {
  date: string;
  count: number;
  held: number;
  amount: number;
  reserved: number;
  movingAverage: number;
  cumulative: number;
};
type Metrics = {
  tests: { count: number; amount: number }[];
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
  const parsedEnd = adminWeekInput(today).safeParse({ end: requestedEnd });
  const selectedEnd = parsedEnd.data?.end;
  const selected = selectedEnd !== undefined;
  const state = { $in: ["paid", "shipped", "held"] as Order["state"][] };
  const latest = selected ? null : await orders.findOne({ state: { $in: ["paid", "shipped"] }, created: { $lte: now }, ...(excludeTests && { stripeTest: { $ne: true } }) },
    { ...deadline, sort: { created: -1 }, projection: { _id: 0, created: 1 } });
  const end = selectedEnd ?? (latest ? localDate.format(latest.created) : today);
  const midnight = Date.parse(end + "T00:00:00+07:00");
  const start = new Date(midnight - 6 * dayMs);
  const seriesStart = new Date(midnight - 12 * dayMs);
  const seriesEnd = new Date(midnight + dayMs);
  const created = { $gte: start, $lte: new Date(Math.min(now.getTime(), seriesEnd.getTime() - 1)) };
  const paid = { $in: ["$state", ["paid", "shipped"]] };
  const salesFilter = excludeTests ? [{ $match: { $or: [{ state: "held" }, { stripeTest: { $ne: true } }] } }] : [];
  const [metrics, days, costs] = await Promise.all([
    orders
      .aggregate<Metrics>([
        { $match: { created, state } },
        {
          $facet: {
            tests: [
              { $match: { stripeTest: true, state: { $ne: "held" } } },
              { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$total" } } },
            ],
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
    orders.aggregate<DailySales>([
      { $match: { created: { ...created, $gte: seriesStart }, state } },
      ...salesFilter,
      { $group: {
        _id: { $dateTrunc: { date: "$created", unit: "day", timezone } },
        count: { $sum: { $cond: [paid, 1, 0] } },
        held: { $sum: { $cond: [paid, 0, 1] } },
        amount: { $sum: { $cond: [paid, "$total", 0] } },
        reserved: { $sum: { $cond: [paid, 0, "$total"] } },
      } },
      { $project: { _id: 0, bucket: "$_id", count: 1, held: 1, amount: 1, reserved: 1 } },
      { $unionWith: { pipeline: [{ $documents: [{ bucket: seriesEnd }] }] } },
      { $densify: { field: "bucket", range: { step: 1, unit: "day", bounds: [seriesStart, seriesEnd] } } },
      { $match: { bucket: { $lt: seriesEnd } } },
      { $fill: { output: { count: { value: 0 }, held: { value: 0 }, amount: { value: 0 }, reserved: { value: 0 } } } },
      { $setWindowFields: {
        sortBy: { bucket: 1 },
        output: { movingAverage: { $avg: "$count", window: { documents: [-6, "current"] } } },
      } },
      { $match: { bucket: { $gte: start } } },
      { $setWindowFields: {
        sortBy: { bucket: 1 },
        output: { cumulative: { $sum: "$count", window: { documents: ["unbounded", "current"] } } },
      } },
      { $sort: { bucket: 1 } },
      { $project: {
        date: { $dateToString: { date: "$bucket", format: "%Y-%m-%d", timezone } },
        count: 1, held: 1, amount: 1, reserved: 1, movingAverage: 1, cumulative: 1,
      } },
    ], deadline).toArray(),
    usage
      .aggregate<{
        _id: { day: string; model: string; operation: UsageOperation };
        cost: number;
        unmetered: number;
        cacheHits: number;
        count: number;
      }>([
        { $match: { created, model: { $ne: "quota" } } },
        {
          $group: {
            _id: { day, model: "$model", operation: { $ifNull: ["$operation", "photo"] } },
            unmetered: { $sum: { $cond: ["$unmetered", 1, 0] } },
            cost: { $sum: "$costUSD" },
            count: { $sum: { $cond: ["$cacheHit", 0, 1] } },
            cacheHits: { $sum: { $cond: ["$cacheHit", 1, 0] } },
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
    products.find(filter, { projection: noVectors })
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
