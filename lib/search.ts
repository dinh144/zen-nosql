import { products, inventory, noVectors } from "./db.ts";
import { type Product, type Slot, type Category, categories, labels, features } from "./model.ts";
import { type SetSlot, type Offer, type OfferEvidence } from "./match.ts";
import { adc, embed } from "./embed.ts";
import { portrait } from "./portraits.ts";
import { semanticIndex, semanticModel } from "./catalogue-indexes.ts";
import type { Document } from "mongodb";

type ExtraBranch = "crop" | "semantic";
type RankingOptions = {
  requireTerms?: boolean;
  fusion?: "rank" | "score";
  weights?: Partial<Record<"words" | "visual" | ExtraBranch, number>>;
  extraBranches?: Partial<Record<ExtraBranch, Document[]>>;
};

export type SemanticIndexStatus = "not-configured" | "not-ready" | "unavailable" | "ready";
let semanticReadiness: { expires: number; status: Promise<SemanticIndexStatus> } | undefined;

export async function semanticIndexStatus(): Promise<SemanticIndexStatus> {
  if (process.env.ZEN_AUTOEMBED !== "1") return "not-configured";
  const now = Date.now();
  if (!semanticReadiness || now >= semanticReadiness.expires) {
    const status = (async (): Promise<SemanticIndexStatus> => {
      try {
        const index: Document | null = await products.listSearchIndexes(semanticIndex.name, { timeoutMS: 1000 }).next();
        return index?.status === "READY" && index.queryable === true ? "ready" : "not-ready";
      } catch {
        return "unavailable";
      }
    })();
    semanticReadiness = { expires: now + 60_000, status };
  }
  return semanticReadiness.status;
}

export function semanticBranch({ category, attributes }: Slot) {
  return [{ $vectorSearch: {
    index: semanticIndex.name, path: "description", model: semanticModel,
    query: { text: attributes + " " + labels[category][1] }, filter: { category }, numCandidates: 400, limit: 40,
  } }];
}

// Studio proposals break score ties before truncating either result list.
export function ranking(slot: Slot, vector?: number[], scoreDetails = false, stable: boolean | "sku" = false, options?: RankingOptions) {
  const { category, attributes } = slot;
  const tie = stable === "sku" ? { "variants.sku": 1, _id: 1 } : { _id: 1 };
  const words = [
    {
      $search: {
        index: "words",
        compound: {
          filter: [{ equals: { path: "category", value: category } }],
          ...(options?.requireTerms && { minimumShouldMatch: 1 }),
          should: [
            {
              text: {
                path: "description",
                query: options?.requireTerms ? attributes : attributes + " " + labels[category][1],
              },
            },
          ],
        },
      },
    },
    ...(stable ? [{ $sort: { score: { $meta: "searchScore" }, ...tie } }] : []),
    { $limit: 40 },
  ];
  const { crop, semantic } = options?.extraBranches ?? {};
  if (!vector && !crop?.length && !semantic?.length) return words;
  const pipelines = {
    words,
    ...(vector && { visual: [
      {
        $vectorSearch: {
          index: "multimodal",
          path: "embedding2",
          queryVector: vector,
          filter: { category },
          limit: 40,
          ...(stable === true ? { exact: true } : { numCandidates: 400 }),
        },
      },
      ...(stable === "sku" ? [{ $sort: { score: { $meta: "vectorSearchScore" }, ...tie } }] : []),
    ] }),
    ...(crop?.length && { crop }),
    ...(semantic?.length && { semantic }),
  };
  const weights = Object.fromEntries(Object.entries(options?.weights ?? {})
    .filter(([name, weight]) => Object.hasOwn(pipelines, name) && weight !== undefined));
  const input = { pipelines };
  const combination = Object.keys(weights).length ? { weights } : undefined;
  return [
    options?.fusion === "score"
      ? { $scoreFusion: { input: { ...input, normalization: "minMaxScaler" }, combination: { method: "avg", ...combination },
        ...(scoreDetails && { scoreDetails: true }) } }
      : { $rankFusion: { input, ...(combination && { combination }), ...(scoreDetails && { scoreDetails: true }) } },
    ...(stable ? [{ $sort: { score: { $meta: "score" }, ...tie } }] : []),
    { $limit: 40 },
  ];
}
export function productEvidence(product: Product): OfferEvidence {
  const feature = features[product.category];
  return { finish: product.attributes?.finish, feature, featureValue: product.attributes?.[feature] };
}

export type FusionDetails = { details?: { inputPipelineName: string; rank?: unknown; value?: unknown; inputPipelineRawScore?: unknown; details?: unknown }[] };

const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : undefined;

export function branchEvidence(details: FusionDetails | undefined, branch: string) {
  const detail = details?.details?.find(detail => detail.inputPipelineName === branch);
  return { rank: finite(detail?.rank), score: finite(detail?.inputPipelineRawScore) };
}

export function vectorScoreEvidence(details: FusionDetails | undefined, branch: "visual" | "semantic") {
  const detail = details?.details?.find(detail => detail.inputPipelineName === branch);
  const score = finite(detail?.inputPipelineRawScore);
  return score === 0 && !Array.isArray(detail?.details) ? null : score ?? null;
}

export function semanticEvidence(details: FusionDetails | undefined, fusion: "rank" | "score") {
  if (fusion === "score") return { rank: null, score: vectorScoreEvidence(details, "semantic") };
  const detail = details?.details?.find(detail => detail.inputPipelineName === "semantic");
  const rank = finite(detail?.rank);
  return rank !== undefined && rank > 0 ? { rank, score: finite(detail?.value) ?? null } : { rank: null, score: null };
}

type SearchRow = Product & {
  details?: FusionDetails;
  source?: OfferEvidence["source"];
  lexicalRank?: number;
};

export function searchEvidence(row: SearchRow): OfferEvidence {
  const words = branchEvidence(row.details, "words");
  const visual = branchEvidence(row.details, "visual");
  return Object.fromEntries(Object.entries({
    ...productEvidence(row), source: row.source, words: row.lexicalRank ?? words.rank, visual: visual.rank,
    wordsScore: words.score, visualScore: visual.score,
  }).filter(([, value]) => value !== undefined));
}

export async function finishPalettes(requested: Category[]) {
  const rows = await products.aggregate<{ _id: Category; finishes: string[] }>([
    { $match: { category: { $in: requested }, "attributes.finish": { $type: "string", $ne: "" } } },
    { $group: { _id: "$category", finishes: { $addToSet: "$attributes.finish" } } },
    { $project: { finishes: { $slice: [{ $sortArray: { input: "$finishes", sortBy: 1 } }, 24] } } },
  ], { maxTimeMS: 4000 }).toArray();
  return new Map(rows.map(row => [row._id, row.finishes]));
}

async function stocked(slot: Slot, rows: SearchRow[], finish?: string, withEvidence = false, size?: string): Promise<SetSlot> {
  const skus = rows.flatMap((p) => p.variants.map((v) => v.sku));
  const stock = new Map(
    (
      await inventory
        .find({ _id: { $in: skus }, ...(withEvidence ? {} : { available: { $gt: 0 } }) })
        .toArray()
    ).map((v) => [v._id, v.available]),
  );
  const soldOut = new Set<string>();
  let finishSoldOut = false;
  const unique = new Map<string, Offer>();
  const looks = new Map<string, string>();
  for (const p of rows) {
    if (p.category !== slot.category) continue;
    for (const v of p.variants) {
      const available = stock.get(v.sku);
      if (available === 0 && finish && p.attributes.finish === finish && (!size || p.attributes[features[p.category]] === size))
        finishSoldOut = true;
      if (available === 0 && soldOut.size < 3) soldOut.add(v.sku);
      if (!available || unique.has(v.sku)) continue;
      looks.set(v.sku, portrait(p) ?? p.images[0]);
      unique.set(v.sku, {
        ...v,
        qty: 1,
        seller: p.seller,
        name: p.name,
        image: p.images[0],
        category: p.category,
        available,
        score: 100 / (1 + unique.size),
        ...(withEvidence && { evidence: searchEvidence(p) }),
      });
    }
  }
  const stockEvidence = soldOut.size ? { soldOut: [...soldOut] } : {};
  const all = [...unique.values()];
  // Put the requested dimension ahead of the shortlist cap without losing
  // mismatches that the proposal can explain.
  if (size) all.sort((a, b) => Number(b.evidence?.featureValue === size) - Number(a.evidence?.featureValue === size));
  // Prefer the first ranked representative of each appearance, while retaining
  // the original ranks and cheap offers for the solver and same-look swaps.
  const seenLooks = new Set<string>();
  const representatives = all.filter(item => {
    const look = looks.get(item.sku)!;
    if (seenLooks.has(look)) return false;
    seenLooks.add(look);
    return true;
  });
  if (finish) {
    const matching = all.filter(item => item.evidence?.finish === finish);
    const cheapest = matching.filter(item => !size || item.evidence?.featureValue === size).sort((a, b) => a.price - b.price)[0];
    const distinct = [...new Map(all.filter(item => item.evidence?.finish !== finish)
      .map(item => [item.evidence?.finish, item] as const).reverse()).values()].reverse();
    const cheap = [...all].sort((a, b) => a.price - b.price).slice(0, 2);
    return { ...slot, ...stockEvidence, finishSoldOut, offers: [...new Set([...matching.slice(0, 3), ...(cheapest ? [cheapest] : []), ...distinct.slice(0, 2), ...cheap, ...all])].slice(0, 8) };
  }
  const seenFinishes = new Set<string>();
  const finishes = representatives.filter(item => {
    const color = item.evidence?.finish;
    if (!color || seenFinishes.has(color)) return false;
    seenFinishes.add(color);
    return true;
  });
  const sized = size ? all.filter(item => item.evidence?.featureValue === size) : [];
  const offers = [...new Set([...sized, ...finishes, ...representatives, ...all])].slice(0, 6);
  for (const item of (sized.length ? sized : all).sort((a, b) => a.price - b.price))
    if (!offers.includes(item) && offers.length < 8) offers.push(item);
  return { ...slot, ...stockEvidence, offers };
}
// The Studio sample needs these seeded products, so sellers cannot delete them.
export const studioSampleIds = Array.from({ length: 12 }, (_, i) => "P" + i);

export async function example(sku?: string) {
  const picked = sku ? await products.findOne({ "variants.sku": sku, category: { $in: categories.slice(0, 4) } },
    { projection: noVectors }) : null;
  const rows = await products
    .find({ _id: { $in: studioSampleIds } }, { projection: noVectors })
    .sort({ "variants.price": -1, _id: 1 })
    .toArray();
  return Promise.all(
    categories.slice(0, 4).map((category) =>
      stocked(
        {
          category,
          box: [0, 0, 1, 1],
          attributes: category,
          uncertain: false,
        },
        picked?.category === category ? [{ ...picked, variants: picked.variants.filter(variant => variant.sku === sku) }, ...rows] : rows,
      ),
    ),
  );
}
// Cache only vectors for owned scenes. Prices and inventory are read on every save.
const sceneVectors = new Map<string, Promise<number[]>>();

export class SearchUnavailable extends Error {}

export async function retrieve(slots: Slot[], sceneId: string | undefined, buyer: string, options?: {
  sizes?: (string | undefined)[];
  finishes?: (string | undefined)[];
  token?: Promise<string | null>;
  crops?: (index: number, token: string | null) => Promise<number[] | null>;
}) {
  const token = await (options?.token ?? adc().catch(() => null));
  const setEdit = options?.finishes !== undefined;
  let hybrid = slots.length > 0;
  const groups = await Promise.all(
    slots.map(async (slot, index) => {
      const query = slot.category + " " + slot.attributes;
      const key = sceneId && JSON.stringify([sceneId, query]);
      let pending = key ? sceneVectors.get(key) : undefined;
      if (!pending && token) {
        pending = embed(query, token, "RETRIEVAL_QUERY", buyer, setEdit ? "set-edit" : "correction");
        if (key) {
          if (sceneVectors.size >= 256) sceneVectors.delete(sceneVectors.keys().next().value!);
          sceneVectors.set(key, pending);
        }
      }
      const [vector, crop] = await Promise.all([
        pending?.catch(() => {
          if (key && sceneVectors.get(key) === pending) sceneVectors.delete(key);
          return null;
        }),
        options?.crops?.(index, token).catch(() => null),
      ]);
      const run = (pipeline: Document[], details = false) =>
        products
          .aggregate<SearchRow>([
            ...pipeline, ...(details ? [{ $set: { details: { $meta: "scoreDetails" } } }] : []),
            { $project: noVectors },
          ], {
            maxTimeMS: 6000,
          })
          .toArray();
      const finish = options?.finishes?.[index];
      const size = options?.sizes?.[index];
      const backfill = (exact?: string) => products
        .find({ category: slot.category, ...(size && { ["attributes." + features[slot.category]]: size }), ...(exact && { "attributes.finish": exact }) }, { projection: noVectors, maxTimeMS: 4000 })
        .sort({ "variants.price": 1, _id: 1 })
        .limit(12)
        .toArray();
      const [rows, cheap, exact] = await Promise.all([
        (async (): Promise<SearchRow[]> => {
          const semantic = await semanticIndexStatus() === "ready" ? semanticBranch(slot) : undefined;
          const cropBranch = crop ? [{ $vectorSearch: {
            index: "multimodal", path: "embedding2", queryVector: crop, filter: { category: slot.category },
            limit: 40, ...(setEdit ? { exact: true } : { numCandidates: 400 }),
          } }] : undefined;
          const asHybrid = (rows: SearchRow[]) => setEdit ? rows.map(row => ({ ...row, source: "hybrid" as const })) : rows;
          if (semantic) {
            const fused = await run(ranking(slot, vector ?? undefined, true, setEdit, { extraBranches: { semantic, crop: cropBranch } }), true).catch(() => []);
            if (fused.some(row => ["semantic", "crop", "visual"].some(branch => branchEvidence(row.details, branch).rank !== undefined)))
              return asHybrid(fused);
          }
          if (cropBranch) {
            const fused = await run(ranking(slot, vector ?? undefined, true, setEdit, { extraBranches: { crop: cropBranch } }), true).catch(() => []);
            if (fused.some(row => branchEvidence(row.details, "crop").rank !== undefined))
              return asHybrid(fused);
          }
          if (vector) {
            const fused = await run(ranking(slot, vector, true, setEdit), true).catch(() => []);
            if (fused.some(row => searchEvidence(row).visual !== undefined))
              return asHybrid(fused);
          }
          hybrid = false;
          const lexical = await run(ranking(slot, undefined, false, setEdit)).catch(() => {
            throw new SearchUnavailable("Keyword search unavailable");
          });
          return setEdit ? lexical.map((row, i) => ({ ...row, source: "lexical", lexicalRank: i + 1 })) : lexical;
        })(),
        backfill(), finish ? backfill(finish) : [],
      ]);
      const extra: SearchRow[] = setEdit ? [...exact, ...cheap].map(row => ({ ...row, source: "backfill" })) : cheap;
      const migrated = rows.concat(extra).some(row => row.images[0]?.startsWith("/portraits/v1/"));
      const initial = await stocked(slot, rows.concat(extra), finish, setEdit || migrated, size);
      if (finish || !initial.offers.some(item => item.image.startsWith("/portraits/v1/")) ||
          new Set(initial.offers.map(item => item.evidence?.finish).filter(Boolean)).size >= 3) return initial;

      // A result window can be dominated by one appearance. Read a bounded
      // category slice and retain only a few candidates for the missing looks.
      const feature = features[slot.category];
      const alternatives = await products.aggregate<SearchRow>([
        { $match: { category: slot.category, "images.0": /^\/portraits\/v1\// } },
        { $sort: { "variants.price": 1, _id: 1 } },
        { $project: noVectors },
        { $group: { _id: ["$attributes.finish", "$attributes." + feature], rows: { $firstN: { input: "$$ROOT", n: 3 } } } },
        { $sort: { _id: 1 } },
        { $limit: 6 },
        { $unwind: "$rows" },
        { $replaceWith: "$rows" },
      ], { maxTimeMS: 2000 }).toArray().catch(() => []);
      if (!alternatives.length) return initial;
      const more = alternatives.filter(row => portrait(row) === row.images[0])
        .map(row => ({ ...row, source: "backfill" as const }));
      return stocked(slot, rows.concat(extra, more), undefined, true, size);
    }),
  );
  return { groups, hybrid };
}
