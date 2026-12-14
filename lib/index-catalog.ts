import { products, client } from "./db.ts";
import { adc, embed } from "./embed.ts";
import { ensureCatalogueIndexes } from "./catalogue-indexes.ts";
try {
  await ensureCatalogueIndexes(products);
  const groups = new Map<string, string[]>();
  for await (const p of products.find({ embedding: { $exists: false } })) {
    const text = p.description;
    if (!groups.has(text)) groups.set(text, []);
    groups.get(text)!.push(p._id);
  }
  if (groups.size) {
    const token = await adc();
    for (const [text, ids] of groups) {
      const vector = await embed(text, token, "RETRIEVAL_DOCUMENT", "system:index", "index");
      await products.updateMany(
        { _id: { $in: ids }, description: text, embedding: { $exists: false } },
        { $set: { embedding: vector } },
      );
    }
  }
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
