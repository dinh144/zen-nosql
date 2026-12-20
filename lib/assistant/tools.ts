import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Document } from "mongodb";
import { z } from "zod";
import { products } from "../db.ts";
import { adc, embed } from "../embed.ts";
import { categories, features, skuPattern, type Category } from "../model.ts";
import { offerQuery } from "../product.ts";
import { ranking } from "../search.ts";
import type { Citation } from "./qa-contract.ts";

export const chatCategory = z.enum(categories);
export const chatSku = z.string().regex(skuPattern);
const limit = z.number().int().min(1).max(8).default(5);
const price = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

type ToolName = "search_products" | "filter_products" | "cheapest_products" | "product_details" | "show_products";
type Step = { id: string; tool: ToolName; pipeline: string; state: "running" | "done" | "error";
  returned?: number; examined?: number; ms?: number };
export type ChatEvent = { event: "step"; data: Step }
  | { event: "products"; data: { items: Citation[] } }
  | { event: "delta"; data: { text: string } }
  | { event: "done"; data: Record<string, never> }
  | { event: "error"; data: { message: string } };
type Emit = (event: ChatEvent) => void;
type Result = { items: Citation[]; examined?: number; siblings?: string[]; total?: number };

type OfferRow = Omit<Citation, "variants" | "seller"> & Citation["variants"][number] & { seller: string | null };
const fields = { _id: 1, name: 1, category: 1, attributes: 1, seller: 1, image: { $first: "$images" } };
const availability = [
  { $lookup: { from: "inventory", localField: "variants.sku", foreignField: "_id", as: "stock" } },
  { $set: { available: { $ifNull: [{ $first: "$stock.available" }, null] } } },
];
const offerFields = [
  { $lookup: { from: "sellers", localField: "seller", foreignField: "_id", as: "shop" } },
  { $project: {
    _id: 1, name: 1, category: 1, attributes: 1, image: 1, available: 1,
    sku: "$variants.sku", price: "$variants.price",
    seller: { $ifNull: [{ $first: "$shop.name" }, "$seller"] },
  } },
];

function citations(rows: OfferRow[], unknownSeller: string) {
  const items = new Map<string, Citation>();
  for (const row of rows) {
    let item = items.get(row._id);
    if (!item) {
      const feature = features[row.category];
      const attributes: Citation["attributes"] = {};
      if (typeof row.attributes.finish === "string") attributes.finish = row.attributes.finish;
      if (typeof row.attributes[feature] === "string") attributes[feature] = row.attributes[feature];
      item = { _id: row._id, name: row.name, category: row.category, attributes,
        seller: row.seller ?? unknownSeller, image: row.image, variants: [] };
      items.set(row._id, item);
    }
    item.variants.push({ sku: row.sku, price: row.price, available: row.available });
  }
  return [...items.values()];
}

function examined(explain: Document | null): number | undefined {
  const stats = explain?.executionStats ?? explain?.stages?.find((stage: Document) => stage.$cursor)?.$cursor?.executionStats;
  const total = stats?.totalDocsExamined;
  return Number.isSafeInteger(total) && total >= 0 ? total : undefined;
}

export function catalogueTools(buyer: string, lang: "vi" | "en", signal: AbortSignal, emit: Emit) {
  const seen = new Map<string, Citation>();
  const unknownSeller = lang === "vi" ? "Chưa rõ" : "Unknown";
  const options = { maxTimeMS: 4000, signal };

  async function aggregate(pipeline: Document[]): Promise<Result> {
    const query = () => products.aggregate<OfferRow>(pipeline, options);
    const [rows, plan] = await Promise.all([
      query().toArray(), query().explain("executionStats").catch(() => null),
    ]);
    return { items: citations(rows, unknownSeller), examined: examined(plan) };
  }

  async function step(tool: ToolName, pipeline: string, run: () => Promise<Result>, show = false) {
    signal.throwIfAborted();
    const start = performance.now();
    const details = { id: crypto.randomUUID(), tool, pipeline };
    emit({ event: "step", data: { ...details, state: "running" } });
    try {
      const { items, examined, siblings, total } = await run();
      signal.throwIfAborted();
      if (show) emit({ event: "products", data: { items } });
      else for (const item of items) {
        for (const variant of item.variants) seen.set(variant.sku, { ...item, variants: [variant] });
      }
      emit({ event: "step", data: { ...details, state: "done", returned: items.length, examined, ms: Math.round(performance.now() - start) } });
      return JSON.stringify({ items, siblings, total });
    } catch {
      emit({ event: "step", data: { ...details, state: "error", ms: Math.round(performance.now() - start) } });
      throw Error(show ? "Only show SKUs returned by earlier catalogue tools." : "The catalogue query did not complete.");
    }
  }

  function byPrice(category: Category, count: number, budget?: { $gte?: number; $lte?: number },
    stock: "in" | "out" | "any" = "in", finish?: string) {
    return aggregate([
      { $match: { category, ...(budget && { variants: { $elemMatch: { price: budget } } }),
        ...(finish && { "attributes.finish": { $regex: `(?:^|\\s)${RegExp.escape(finish)}(?:\\s|$)`, $options: "i" } }) } },
      { $project: { ...fields, "variants.sku": 1, "variants.price": 1 } },
      { $unwind: "$variants" },
      ...(budget ? [{ $match: { "variants.price": budget } }] : []),
      ...(stock === "any" ? [] : [
        ...availability, { $match: { available: stock === "out" ? 0 : { $gt: 0 } } },
      ]),
      { $sort: { "variants.price": 1, "variants.sku": 1 } },
      { $limit: count },
      ...(stock === "any" ? availability : []),
      ...offerFields,
    ]);
  }

  return [
    betaZodTool({
      name: "search_products",
      description: "Search one catalogue category for a short description of the products the shopper wants.",
      inputSchema: z.strictObject({ category: chatCategory, query: z.string().trim().min(1).max(400), limit }),
      async run(input) {
        const search = (vector?: number[]) => aggregate([
          ...ranking({ category: input.category, attributes: input.query, box: [0, 0, 1, 1], uncertain: false }, vector),
          { $limit: input.limit },
          { $project: { ...fields, variants: { $slice: ["$variants", 8] } } },
          { $unwind: "$variants" }, ...availability, ...offerFields,
        ]);
        try {
          return await step("search_products", "$rankFusion", async () => {
            const token = await adc();
            signal.throwIfAborted();
            const vector = await embed(`${input.category} ${input.query}`, token, "RETRIEVAL_QUERY", buyer, "catalogue");
            signal.throwIfAborted();
            return search(vector);
          });
        } catch {
          return step("search_products", "$search", () => search());
        }
      },
    }),
    betaZodTool({
      name: "filter_products",
      description: "Filter exact offers by inclusive VND limits, stock (out = zero, in = available), finish (literal English color word), and/or price strictly below cheaperThan SKU. secondCategory returns the cheapest in-stock pair within maxPrice total, or an empty list.",
      inputSchema: z.strictObject({ category: chatCategory, minPrice: price.optional(), maxPrice: price.optional(), limit,
        stock: z.enum(["in", "out", "any"]).optional(), finish: z.string().trim().min(1).max(60).optional(),
        cheaperThan: chatSku.optional(), secondCategory: chatCategory.optional() }),
      run(input) {
        return step("filter_products", "$match + $sort", async () => {
          const min = input.minPrice ?? 0;
          let max = input.maxPrice ?? Number.MAX_SAFE_INTEGER;
          if (min > max) throw Error("Invalid price range");
          if (input.cheaperThan) {
            const reference = await offerQuery(input.cheaperThan)?.next();
            if (!reference || reference.category !== input.category) throw Error("Unknown reference");
            max = Math.min(max, reference.price - 1);
          }
          if (input.secondCategory) {
            if (input.secondCategory === input.category || input.stock === "out" || min) throw Error("Invalid pair");
            const pair = await Promise.all([byPrice(input.category, 1, undefined, "in", input.finish), byPrice(input.secondCategory, 1)]);
            const items = pair.flatMap(result => result.items);
            const total = items.reduce((sum, item) => sum + item.variants[0].price, 0);
            return items.length === 2 && total <= max ? { items, total } : { items: [] };
          }
          return byPrice(input.category, input.limit, { $gte: min, $lte: max }, input.stock ?? (input.cheaperThan ? "in" : "any"), input.finish);
        });
      },
    }),
    betaZodTool({
      name: "cheapest_products",
      description: "Find the cheapest in-stock offers in one category across the catalogue.",
      inputSchema: z.strictObject({ category: chatCategory, limit }),
      run: (input) => step("cheapest_products", "$lookup + $sort", () => byPrice(input.category, input.limit)),
    }),
    betaZodTool({
      name: "product_details",
      description: "Look up one exact SKU and list its other variant codes in siblings. Look up each sibling for its own price and stock.",
      inputSchema: z.strictObject({ sku: chatSku }),
      run: ({ sku }) => step("product_details", "offerQuery", async () => {
        const query = offerQuery(sku);
        if (!query) return { items: [] };
        const [product, offers, plan] = await Promise.all([
          products.findOne({ "variants.sku": sku }, { projection: { _id: 1 }, ...options }),
          query.toArray(), query.clone().explain("executionStats").catch(() => null),
        ]);
        const offer = offers.find((candidate) => candidate.sku === sku);
        return { items: product && offer ? citations([{
          _id: product._id, name: offer.name, category: offer.category, attributes: offer.attributes,
          seller: offer.shop, image: offer.image, sku: offer.sku, price: offer.price, available: offer.available,
        }], unknownSeller) : [], examined: examined(plan), siblings: offer?.siblings.filter(code => code !== sku) };
      }),
    }),
    betaZodTool({
      name: "show_products",
      description: "Show product cards for exact SKUs already returned by earlier tools in this request. Do not invent SKUs.",
      inputSchema: z.strictObject({ skus: z.array(chatSku).min(1).max(8) }),
      run: ({ skus }) => step("show_products", "citations", async () => {
        const items = new Map<string, Citation>();
        for (const sku of new Set(skus)) {
          const item = seen.get(sku);
          if (!item) throw Error("Unknown SKU");
          const previous = items.get(item._id);
          items.set(item._id, { ...item, variants: [...(previous?.variants ?? []), ...item.variants] });
        }
        return { items: [...items.values()] };
      }, true),
    }),
  ];
}
