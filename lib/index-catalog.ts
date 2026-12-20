import { client } from "./db.ts";
import { EmbeddingHttpError } from "./embed.ts";
import { indexCatalogue } from "./catalogue-embeddings.ts";

try {
  const result = await indexCatalogue();
  console.log("Embedded", result.pairs, "image-description pairs;", result.products, "indexed products");
} catch (error) {
  console.error("Catalogue indexing failed:", error instanceof Error ? error.name : "Error",
    error instanceof EmbeddingHttpError ? error.status : (error as { code?: number })?.code);
  process.exitCode = 1;
} finally {
  await client.close();
}
