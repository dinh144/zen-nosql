import { products, client } from "./db.ts";
import { labels } from "./model.ts";
import { adc, embed } from "./embed.ts";
try {
  const existing = await products.listSearchIndexes().toArray();
  if (!existing.some((x) => x.name === "words"))
    await products.createSearchIndex({
      name: "words",
      definition: {
        mappings: {
          dynamic: false,
          fields: {
            category: { type: "token" },
            description: { type: "string" },
          },
        },
      },
    });
  const groups = new Map<string, string[]>();
  for await (const p of products.find({ embedding: { $exists: false } })) {
    const text = [...labels[p.category], ...Object.values(p.attributes)].join(
      " ",
    );
    if (!groups.has(text)) groups.set(text, []);
    groups.get(text)!.push(p._id);
  }
  if (groups.size) {
    const token = await adc();
    for (const [text, ids] of groups) {
      const vector = await embed(text, token, "RETRIEVAL_DOCUMENT");
      await products.updateMany(
        { _id: { $in: ids } },
        { $set: { embedding: vector } },
      );
    }
  }
  if (!existing.some((x) => x.name === "visual"))
    await products.createSearchIndex({
      name: "visual",
      type: "vectorSearch",
      definition: {
        fields: [
          {
            type: "vector",
            path: "embedding",
            numDimensions: 256,
            similarity: "cosine",
          },
          { type: "filter", path: "category" },
        ],
      },
    });
  console.log(
    "Embedded",
    groups.size,
    "descriptions,",
    await products.countDocuments({ embedding: { $exists: true } }),
    "products",
  );
} catch (e) {
  console.error(
    e instanceof Error ? e.name : "Error",
    (e as { code?: number }).code,
  );
  process.exitCode = 1;
} finally {
  await client.close();
}
