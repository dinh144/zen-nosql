import type { Collection, SearchIndexDescription } from "mongodb";
import type { Product } from "./model.ts";

export const catalogueIndexes: SearchIndexDescription[] = [
  {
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
  },
  {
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
  },
];

export async function ensureCatalogueIndexes(products: Collection<Product>) {
  const existing = await products.listSearchIndexes().toArray();
  for (const index of catalogueIndexes) {
    if (!existing.some(({ name }) => name === index.name)) await products.createSearchIndex(index);
  }
}
