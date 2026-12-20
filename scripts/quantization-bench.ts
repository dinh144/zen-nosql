import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { MongoClient, MongoServerError, type Collection, type Document } from "mongodb";
import type { Product } from "../lib/model.ts";

const queryCount = 50;
const topK = 10;
const dimensions = 768;
const numCandidates = 400;
const indexes = [
  { name: "multimodal", quantization: "scalar" },
  { name: "multimodal_float", quantization: "none" },
] as const;
const floatIndex = indexes[1].name;
const exec = promisify(execFile);

class BenchmarkError extends Error {}

export function localMongoUri(value: string | undefined) {
  const uri = URL.parse(value ?? "");
  if (!uri || uri.protocol !== "mongodb:" || !["127.0.0.1", "[::1]"].includes(uri.hostname) ||
      [...uri.searchParams.keys()].some(key => !["authsource", "directconnection"].includes(key.toLowerCase()))) {
    throw new BenchmarkError("MONGODB_URI must use a numeric loopback host and only authSource/directConnection options");
  }
  return uri.href;
}

export function percentiles(samples: number[]) {
  const sorted = samples.toSorted((left, right) => left - right);
  return { p50: sorted[Math.ceil(0.50 * sorted.length) - 1], p95: sorted[Math.ceil(0.95 * sorted.length) - 1] };
}

export function recallAt10(exactIds: string[], approximateIds: string[]) {
  const approximate = new Set(approximateIds);
  return exactIds.filter(id => approximate.has(id)).length / topK;
}

type Hit = { _id: string; score: number };

async function search(products: Collection<Product>, queryId: string, queryVector: number[], index: string, exact = false) {
  const started = performance.now();
  const rows = await products.aggregate<Hit>([
    { $vectorSearch: {
      index, path: "embedding2", queryVector,
      limit: topK + (exact ? 2 : 1),
      ...(exact ? { exact: true } : { numCandidates }),
    } },
    { $project: { score: { $meta: "vectorSearchScore" } } },
  ], { maxTimeMS: 10_000 }).toArray();
  const latencyMs = performance.now() - started;
  const neighbors = rows.filter(({ _id }) => _id !== queryId);
  if (neighbors.length < topK + Number(exact)) throw new BenchmarkError(`Too few hits from ${index}`);
  return {
    ids: neighbors.slice(0, topK).map(({ _id }) => _id),
    boundaryTie: exact && neighbors[topK - 1].score === neighbors[topK].score,
    latencyMs,
  };
}

async function indexSize(index: Document, mongotDataDir: string | undefined) {
  const bytes = index.indexSizeBytes;
  if (Number.isSafeInteger(bytes) && bytes > 0) return { bytes, source: "$listSearchIndexes.indexSizeBytes" };
  const missing = "$listSearchIndexes did not report indexSizeBytes";
  if (!mongotDataDir) return { bytes: null, reason: `${missing}; MONGOT_DATA_DIR not set` };

  const indexId = String(index.id);
  if (!/^[a-f0-9]{24}$/.test(indexId)) return { bytes: null, reason: `${missing}; no usable index ID` };
  try {
    const entries = await readdir(mongotDataDir, { withFileTypes: true });
    const matches = entries.filter(entry => entry.isDirectory() &&
      (entry.name === indexId || entry.name.startsWith(`${indexId}_`)));
    if (matches.length === 1) {
      const { stdout } = await exec("du", ["-s", "-B1", "--", resolve(mongotDataDir, matches[0].name)]);
      const allocatedBytes = Number(stdout.split("\t", 1)[0]);
      if (Number.isSafeInteger(allocatedBytes) && allocatedBytes > 0) {
        return { bytes: allocatedBytes, source: "du -s -B1 of the mongot index data directory (allocated bytes)" };
      }
    }
  } catch {
    return { bytes: null, reason: `${missing}; could not read local mongot index size` };
  }
  return { bytes: null, reason: `${missing}; no single measurable mongot directory for the index ID` };
}

async function indexSizes(metadata: Document[], mongotDataDir: string | undefined) {
  return Promise.all(indexes.map(async ({ name, quantization }) => {
    const index = metadata.find(entry => entry.name === name);
    const fields: Document[] | undefined = index?.latestDefinition?.fields;
    if (index?.status !== "READY" || index.queryable !== true || !Array.isArray(fields) ||
        !fields.some(field => field.type === "vector" && field.path === "embedding2" &&
          field.numDimensions === dimensions && field.similarity === "cosine" &&
          (field.quantization ?? "none") === quantization)) {
      throw new BenchmarkError(`${name} is not ready with the expected vector definition`);
    }
    return { name, quantization, size: await indexSize(index, mongotDataDir) };
  }));
}

async function benchmark(products: Collection<Product>) {
  const sizes = await indexSizes(await products.listSearchIndexes().toArray(), process.env.MONGOT_DATA_DIR);
  const sources = await products.find({ embedding2: { $type: "array" } }, { projection: { _id: 1 } })
    .sort({ _id: 1 }).toArray();
  if (sources.length < queryCount) throw new BenchmarkError(`Need ${queryCount} stored vectors`);
  const sampleIds = Array.from({ length: queryCount }, (_, sample) =>
    sources[Math.floor(sample * sources.length / queryCount)]._id);
  const sample = await products.find({ _id: { $in: sampleIds } }, { projection: { embedding2: 1 } })
    .sort({ _id: 1 }).toArray();
  if (sample.length !== queryCount) throw new BenchmarkError("Stored query sample changed during selection");

  const exactTimes: number[] = [];
  const approximate = indexes.map(() => ({ times: [] as number[], recalls: [] as number[] }));
  let exactBoundaryTies = 0;
  for (const [position, { _id, embedding2 }] of sample.entries()) {
    if (!Array.isArray(embedding2) || embedding2.length !== dimensions || !embedding2.every(Number.isFinite)) {
      throw new BenchmarkError("Sample must contain finite 768-dimensional stored vectors");
    }
    const exact = await search(products, _id, embedding2, floatIndex, true);
    exactTimes.push(exact.latencyMs);
    exactBoundaryTies += Number(exact.boundaryTie);
    for (let offset = 0; offset < indexes.length; offset++) {
      const which = (position + offset) % indexes.length;
      const result = await search(products, _id, embedding2, indexes[which].name);
      approximate[which].times.push(result.latencyMs);
      approximate[which].recalls.push(recallAt10(exact.ids, result.ids));
    }
  }

  return {
    database: "goc",
    collection: "products",
    vectorPath: "embedding2",
    dimensions,
    productsWithVectorArray: sources.length,
    queryCount,
    sampling: "Evenly spaced by product ID; stored vectors; source product excluded from results",
    latency: "Sequential client-side aggregate and result fetch, nearest-rank percentiles, no warm-up",
    recall: "Mean fraction of the exact top 10 product IDs returned in the ANN top 10; strict ID overlap even at score ties",
    topK,
    numCandidates,
    exactBaseline: { index: floatIndex, latencyMs: percentiles(exactTimes), boundaryTieQueries: exactBoundaryTies },
    indexes: sizes.map((size, position) => ({
      ...size,
      latencyMs: percentiles(approximate[position].times),
      recallAt10: approximate[position].recalls.reduce((sum, recall) => sum + recall, 0) / queryCount,
    })),
  };
}

async function main() {
  const client = new MongoClient(localMongoUri(process.env.MONGODB_URI), {
    directConnection: true,
    serverSelectionTimeoutMS: 5000,
  });
  try {
    const result = await benchmark(client.db("goc").collection<Product>("products"));
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await client.close();
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof BenchmarkError ? error.message : error instanceof MongoServerError
      ? `Benchmark failed with MongoDB server code ${error.code}` : "Benchmark failed to connect or complete the read-only queries");
    process.exitCode = 1;
  });
}
