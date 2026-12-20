import { realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { products } from "./db.ts";
import { adc, embedImage, EmbeddingHttpError } from "./embed.ts";
import { catalogueIndexesReady, ensureCatalogueIndexes } from "./catalogue-indexes.ts";
import { ranking } from "./search.ts";

const missing = { embedding2: { $exists: false } };

export async function loadCatalogueJpeg(image: string) {
  const publicRoot = await realpath(fileURLToPath(new URL("../public", import.meta.url)));
  if (!image?.startsWith("/")) throw Error("Expected a local catalogue image");
  const path = resolve(publicRoot, "." + image);
  if (!path.startsWith(publicRoot + sep)) throw Error("Expected a local catalogue image");
  const source = await realpath(path);
  if (!source.startsWith(publicRoot + sep)) throw Error("Expected a local catalogue image");
  return sharp(source).jpeg().toBuffer();
}

export async function indexCatalogue() {
  await ensureCatalogueIndexes(products);
  const groups = new Map<string, { image: string; text: string; ids: string[] }>();
  for await (const { _id, description: text, images } of products.find(missing, { projection: { description: 1, images: 1 } })) {
    const image = images[0];
    const key = JSON.stringify([image, text]);
    const group = groups.get(key);
    if (group) group.ids.push(_id);
    else groups.set(key, { image, text, ids: [_id] });
  }

  if (groups.size) {
    const jpegs = new Map<string, Promise<Buffer>>();
    let token = adc();
    await token;
    async function vectorFor(jpeg: Buffer, text: string) {
      let retries = 0;
      let refreshed = false;
      for (;;) {
        const attemptToken = token;
        try {
          return await embedImage(jpeg, await attemptToken, "system:index", "index", text);
        } catch (error) {
          if (!(error instanceof EmbeddingHttpError)) throw error;
          if (error.status === 401 && !refreshed) {
            if (token === attemptToken) token = adc();
            refreshed = true;
          } else if ((error.status === 429 || error.status >= 500) && retries < 3) {
            await delay(250 * 2 ** retries++);
          } else {
            throw error;
          }
        }
      }
    }

    const remaining = groups.values();
    let stopped = false;
    const worker = async () => {
      try {
        while (!stopped) {
          const next = remaining.next();
          if (next.done) return;
          const { image, text, ids } = next.value;
          if (!jpegs.has(image)) jpegs.set(image, loadCatalogueJpeg(image));
          const vector = await vectorFor(await jpegs.get(image)!, text);
          await products.updateMany(
            { _id: { $in: ids }, description: text, "images.0": image, ...missing },
            { $set: { embedding2: vector } },
          );
        }
      } catch (error) {
        stopped = true;
        throw error;
      }
    };
    const results = await Promise.allSettled(Array.from({ length: Math.min(6, groups.size) }, worker));
    const failure = results.find(result => result.status === "rejected");
    if (failure) throw failure.reason;
  }

  const unindexed = await products.countDocuments(missing);
  if (unindexed) throw Error("Products changed during indexing; rerun the backfill");
  const deadline = Date.now() + 90_000;
  while (!catalogueIndexesReady(await products.listSearchIndexes().toArray())) {
    if (Date.now() >= deadline) throw Error("New search indexes are not ready; rerun the backfill");
    await delay(1000);
  }
  return {
    pairs: groups.size,
    products: await products.countDocuments({ embedding2: { $exists: true } }),
  };
}

export async function checkCatalogueSearch(dropLegacy = false) {
  const indexes = await products.listSearchIndexes().toArray();
  if (!catalogueIndexesReady(indexes)) throw Error("Catalogue search indexes are not ready");

  const attributes = "graphite claw grip";
  const category = "mouse";
  const sample = await products.findOne({ category, embedding2: { $exists: true } }, { projection: { embedding2: 1 } });
  const vector = sample?.embedding2;
  if (vector?.length !== 768 || !vector.every(Number.isFinite)) throw Error("Missing valid mouse embedding");
  const rows = await products.aggregate<{
    category: string; details?: { details?: { inputPipelineName: string; rank: number }[] };
  }>([
    ...ranking({ category, attributes, box: [0, 0, 1, 1], uncertain: false }, vector, true),
    { $project: { category: 1, details: { $meta: "scoreDetails" } } },
  ], { maxTimeMS: 6000 }).toArray();
  if (!rows.length || rows.some(row => row.category !== category)) throw Error("Hybrid search returned invalid mouse results");
  for (const branch of ["words", "visual"]) {
    if (!rows.some(row => row.details?.details?.some(detail => detail.inputPipelineName === branch &&
        typeof detail.rank === "number"))) throw Error("Search fusion is missing results from " + branch);
  }

  const exact = await products.aggregate<{ category: string }>([
    { $vectorSearch: { index: "multimodal_float", path: "embedding2", queryVector: vector,
      filter: { category }, exact: true, limit: 1 } },
    { $project: { category: 1 } },
  ], { maxTimeMS: 6000 }).toArray();
  if (!exact.length || exact.some(row => row.category !== category)) throw Error("Exact vector search returned invalid mouse results");

  const retired = dropLegacy && indexes.some(index => index.name === "visual");
  if (retired) {
    if (await products.countDocuments(missing)) throw Error("Products still lack embeddings; rerun the backfill");
    await products.dropSearchIndex("visual");
  }
  return { query: attributes, results: rows.length, retired };
}
