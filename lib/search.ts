import { products, inventory } from "./db.ts";
import { type Product, type Slot, categories, labels } from "./model.ts";
import { type SetSlot, type Offer } from "./match.ts";
import { adc, embed } from "./embed.ts";
import type { Document } from "mongodb";

export function ranking(slot: Slot, vector?: number[]) {
  const { category, attributes } = slot;
  const words = [
    {
      $search: {
        index: "words",
        compound: {
          filter: [{ equals: { path: "category", value: category } }],
          should: [
            {
              text: {
                path: "description",
                query: attributes + " " + labels[category][1],
              },
            },
          ],
        },
      },
    },
    { $limit: 40 },
  ];
  if (!vector) return words;
  return [
    {
      $rankFusion: {
        input: {
          pipelines: {
            words,
            visual: [
              {
                $vectorSearch: {
                  index: "visual",
                  path: "embedding",
                  queryVector: vector,
                  filter: { category },
                  limit: 40,
                  numCandidates: 400,
                },
              },
            ],
          },
        },
      },
    },
    { $limit: 40 },
  ];
}
async function stocked(slot: Slot, rows: Product[]): Promise<SetSlot> {
  const skus = rows.flatMap((p) => p.variants.map((v) => v.sku));
  const stock = new Map(
    (
      await inventory
        .find({ _id: { $in: skus }, available: { $gt: 0 } })
        .toArray()
    ).map((v) => [v._id, v.available]),
  );
  const unique = new Map<string, Offer>();
  for (const p of rows) {
    if (p.category !== slot.category) continue;
    for (const v of p.variants) {
      const available = stock.get(v.sku);
      if (!available || unique.has(v.sku)) continue;
      unique.set(v.sku, {
        ...v,
        qty: 1,
        seller: p.seller,
        name: p.name,
        image: p.images[0],
        category: p.category,
        available,
        score: 100 / (1 + unique.size),
      });
    }
  }
  const all = [...unique.values()];
  const offers = all.slice(0, 6);
  for (const item of all.sort((a, b) => a.price - b.price))
    if (!offers.includes(item) && offers.length < 8) offers.push(item);
  return { ...slot, offers };
}
export async function example() {
  const rows = await products
    .find({ _id: { $in: Array.from({ length: 12 }, (_, i) => "P" + i) } })
    .sort({ "variants.price": -1 })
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
        rows,
      ),
    ),
  );
}
export async function retrieve(slots: Slot[]) {
  const token = await adc().catch(() => null);
  let hybrid = !!token;
  const groups = await Promise.all(
    slots.map(async (slot) => {
      const vector = token
        ? await embed(
            slot.category + " " + slot.attributes,
            token,
            "RETRIEVAL_QUERY",
          ).catch(() => null)
        : null;
      const run = (pipeline: Document[]) =>
        products
          .aggregate<Product>([...pipeline, { $project: { embedding: 0 } }], {
            maxTimeMS: 6000,
          })
          .toArray();
      let rows: Product[] = [];
      if (vector) rows = await run(ranking(slot, vector)).catch(() => []);
      if (!rows.length) {
        hybrid = false;
        rows = await run(ranking(slot));
      }
      const cheap = await products
        .find({ category: slot.category }, { projection: { embedding: 0 } })
        .sort({ "variants.price": 1 })
        .limit(12)
        .toArray();
      return stocked(slot, rows.concat(cheap));
    }),
  );
  return { groups, hybrid };
}
