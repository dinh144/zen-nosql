import { client, inventory, products } from "./db.ts";
import { Conflict, holdUnits } from "./checkout.ts";
import { sellerOrderCursor, sellerOrderPage, sellerOrders } from "./seller-orders.ts";
import { branchEvidence, ranking, semanticBranch, semanticEvidence, semanticIndexStatus, vectorScoreEvidence, type FusionDetails } from "./search.ts";
import { adc, embed } from "./embed.ts";
import { features, labels, type Category, type Slot } from "./model.ts";

// Exercise checkout's guarded write in independent transactions without publishing
// a temporary product or adding artificial orders to the sales report.
export async function lastUnitRace() {
  const sku = "race-" + Date.now() + "-" + crypto.randomUUID();
  await inventory.insertOne({ _id: sku, available: 1, held: 0 });
  try {
    const attempt = () => client.withSession(session =>
      session.withTransaction(() => holdUnits(sku, 1, session)));
    const results = await Promise.allSettled([attempt(), attempt()]);
    for (const result of results) {
      if (result.status === "rejected" && !(result.reason instanceof Conflict)) throw result.reason;
    }
    const stock = await inventory.findOne({ _id: sku });
    if (!stock) throw Error("Missing race inventory");
    const wins = results.filter(result => result.status === "fulfilled").length;
    return { sku, wins, conflicts: results.length - wins, available: stock.available, held: stock.held };
  } finally {
    const cleanup = await inventory.deleteOne({ _id: sku });
    if (cleanup.deletedCount !== 1) throw Error("Race inventory cleanup failed");
  }
}

export async function previewHold(sku: string) {
  return client.withSession(async (session) => {
    session.startTransaction();
    try {
      const before = await inventory.findOne({ _id: sku }, { session });
      if (!before || before.available < 1) return null;
      await holdUnits(sku, 1, session);
      const after = await inventory.findOne({ _id: sku }, { session });
      if (!after) return null;
      return { available: before.available, held: before.held, nextAvailable: after.available, nextHeld: after.held };
    } finally {
      // This preview never commits or creates an order.
      await session.abortTransaction();
    }
  });
}

type Hit = { sku: string; details?: FusionDetails };
export type SemanticRun = "not-run" | "fallback" | "contributed" | "no-contribution";

async function tryFusion<HitWithEvidence extends { semantic: number | null; semanticScore: number | null }>(
  enabled: boolean, run: (withSemantic: boolean) => Promise<HitWithEvidence[] | null>,
): Promise<{ hits: HitWithEvidence[] | null; semantic: SemanticRun }> {
  if (enabled) {
    const hits = await run(true).catch(() => null);
    if (hits) return { hits, semantic: hits.some(hit => hit.semantic !== null || hit.semanticScore !== null)
      ? "contributed" : "no-contribution" };
  }
  return { hits: await run(false).catch(() => null), semantic: enabled ? "fallback" : "not-run" };
}

function fusionOptions(slot: Slot, fusion: "rank" | "score", withSemantic: boolean) {
  return { fusion, weights: { words: 1, visual: 1, ...(withSemantic && { semantic: 1 }) },
    extraBranches: withSemantic ? { semantic: semanticBranch(slot) } : undefined };
}

export async function compareSearch(admin: string, attributes = "graphite claw grip", category: Category = "mouse") {
  const query = attributes + " " + labels[category][1];
  const terms = labels[category].reduce((text, label) => text.replace(
    new RegExp(`(?<![\\p{L}\\p{N}])${RegExp.escape(label)}(?![\\p{L}\\p{N}])`, "giu"), " "), attributes).trim();
  const slot: Slot = { category, attributes: terms || labels[category][1], uncertain: false, box: [0, 0, 1, 1] };
  const run = async (vector?: number[], fusion: "rank" | "score" = "rank", withSemantic = false) => {
    const stages = ranking(slot, vector, !!vector, "sku", { ...fusionOptions(slot, fusion, withSemantic), requireTerms: true });
    const rows = await products.aggregate<Hit & { name: string }>([
      ...stages,
      { $limit: 3 },
      { $project: { _id: 0, name: 1, sku: { $first: "$variants.sku" },
        ...(vector && { details: { $meta: "scoreDetails" } }) } },
    ], { maxTimeMS: 6000 }).toArray();
    return rows.map((hit, i) => {
      const words = branchEvidence(hit.details, "words");
      const visual = branchEvidence(hit.details, "visual");
      const semantic = semanticEvidence(withSemantic ? hit.details : undefined, fusion);
      return { sku: hit.sku, name: hit.name, words: vector ? words.rank ?? null : i + 1,
        visual: visual.rank ?? null, wordsScore: words.score ?? null,
        visualScore: fusion === "score" ? vectorScoreEvidence(hit.details, "visual") : visual.score ?? null,
        semantic: semantic.rank, semanticScore: semantic.score };
    });
  };
  const keywords = await run().catch(() => null);
  if (keywords?.length === 0) return { query, keywords, hybrid: [], scoreFusion: [], fallback: false,
    index: await semanticIndexStatus(), rankSemantic: "not-run" as const, scoreSemantic: "not-run" as const, observedAt: new Date() };
  const [vector, index] = await Promise.all([
    adc().then(token => embed(query, token, "RETRIEVAL_QUERY", admin, "comparison")).catch(() => null),
    semanticIndexStatus(),
  ]);
  const fuse = async (fusion: "rank" | "score") => {
    if (!vector) return { hits: null, semantic: "not-run" as const };
    const result = await tryFusion(index === "ready", enabled => run(vector, fusion, enabled));
    const { hits, semantic } = result;
    if (!hits || semantic === "contributed" || (semantic === "no-contribution" && !hits.length)) return result;
    if (fusion === "rank") return hits.some(hit => hit.visual !== null) ? result : { hits: null, semantic };
    if (hits.some(hit => hit.visualScore !== null && hit.visualScore !== 0)) return result;
    if (hits.some(hit => hit.visualScore === 0)) {
      const firstStage = ranking(slot, vector, true, "sku", fusionOptions(slot, fusion, false))[0];
      const visualStage = "$scoreFusion" in firstStage ? firstStage.$scoreFusion?.input.pipelines.visual?.[0] : undefined;
      if (visualStage) {
        try {
          const visualHits = await products.aggregate([visualStage, { $limit: 1 }, { $project: { _id: 1 } }], { maxTimeMS: 6000 }).toArray();
          if (visualHits.length) return result;
        } catch {}
      }
    }
    return { hits: null, semantic };
  };
  const [rank, score] = await Promise.all([fuse("rank"), fuse("score")]);
  return { query, keywords, hybrid: rank.hits, scoreFusion: score.hits, fallback: !rank.hits?.length && !score.hits?.length,
    index, rankSemantic: rank.semantic, scoreSemantic: score.semantic, observedAt: new Date() };
}

const sourceSku = "G4";

async function retrieveEvidence() {
  const [sample, index] = await Promise.all([products.findOne({ "variants.sku": sourceSku },
    { projection: { category: 1, attributes: 1, embedding2: 1 } }), semanticIndexStatus()]);
  if (!sample) return { hit: null, index, semantic: "not-run" as const };
  const slot: Slot = {
    category: sample.category, attributes: sample.attributes.finish + " " + sample.attributes[features[sample.category]],
    uncertain: false, box: [0, 0, 1, 1],
  };
  const project = { _id: 0, sku: { $first: "$variants.sku" }, seller: 1 };
  let semantic: SemanticRun = "not-run";
  if (sample.embedding2) {
    const fused = await tryFusion(index === "ready", async enabled => {
      const hit = await products.aggregate<Hit & { seller: string }>([
        ...ranking(slot, sample.embedding2, true, "sku", fusionOptions(slot, "rank", enabled)),
        { $limit: 1 },
        { $project: { ...project, details: { $meta: "scoreDetails" } } },
      ], { maxTimeMS: 4000 }).next();
      if (!hit) return [];
      const detail = semanticEvidence(enabled ? hit.details : undefined, "rank");
      return [{ sku: hit.sku, seller: hit.seller, hybrid: true,
        words: branchEvidence(hit.details, "words").rank ?? null, visual: branchEvidence(hit.details, "visual").rank ?? null,
        semantic: detail.rank, semanticScore: detail.score }];
    });
    semantic = fused.semantic;
    if (fused.hits?.length) return { hit: fused.hits[0], index, semantic };
  }
  const hit = await products.aggregate<Hit & { seller: string }>([
    ...ranking(slot, undefined, false, "sku"), { $limit: 1 }, { $project: project },
  ], { maxTimeMS: 4000 }).next().catch(() => null);
  return { hit: hit && { sku: hit.sku, seller: hit.seller, hybrid: false, words: 1, visual: null,
    semantic: null, semanticScore: null }, index, semantic };
}

function planDetails(explain: Awaited<ReturnType<ReturnType<typeof sellerOrders>["explain"]>> | null) {
  const stats = explain?.executionStats;
  if (!stats) return null;
  const indexes = new Set<string>();
  let blockingSort = false;
  function walk(node: unknown) {
    if (!node || typeof node !== "object") return;
    const stage = node as Record<string, unknown>;
    if (typeof stage.indexName === "string") indexes.add(stage.indexName);
    if (stage.stage === "SORT") blockingSort = true;
    for (const value of Object.values(stage)) walk(value);
  }
  const winningPlan = explain?.queryPlanner?.winningPlan;
  walk(winningPlan?.queryPlan ?? winningPlan);
  return {
    index: [...indexes].join(", ") || null,
    examined: stats.totalDocsExamined as number,
    keys: stats.totalKeysExamined as number,
    returned: stats.nReturned as number,
    blockingSort,
  };
}

async function cursorEvidence(seller: string) {
  const { next } = await sellerOrderPage(seller);
  return next ? sellerOrderCursor(seller, next).maxTimeMS(3000).explain("executionStats") : null;
}

export async function mongoEvidence() {
  const { hit, index, semantic } = await retrieveEvidence();
  const sku = hit?.sku ?? sourceSku;
  const seller = hit?.seller ?? (await products.findOne(
    { "variants.sku": sku }, { projection: { seller: 1 } },
  ))?.seller;
  const [plan, cursorPlan, stock] = await Promise.all([
    seller ? sellerOrders(seller).maxTimeMS(3000).explain("executionStats").catch(() => null) : null,
    seller ? cursorEvidence(seller).catch(() => null) : null,
    previewHold(sku).catch(() => null),
  ]);
  const afterRollback = stock ? await inventory.findOne({ _id: sku }, { projection: { available: 1, held: 1 } }).catch(() => null) : null;
  return {
    sourceSku, sku, stock, observedAt: new Date(),
    afterRollback: afterRollback ? { available: afterRollback.available, held: afterRollback.held } : null,
    index, semantic,
    retrieval: hit ? { winningSku: hit.sku, hybrid: hit.hybrid, words: hit.words, visual: hit.visual,
      semantic: hit.semantic, semanticScore: hit.semanticScore } : null,
    plan: planDetails(plan),
    cursorPlan: planDetails(cursorPlan),
  };
}
