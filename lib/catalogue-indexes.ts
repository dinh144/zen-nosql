import { isDeepStrictEqual } from "node:util";
import type { Collection, Document, SearchIndexDescription } from "mongodb";
import type { Product } from "./model.ts";

function multimodalIndex(name: string, quantization: "scalar" | "none"): SearchIndexDescription {
  return {
    name,
    type: "vectorSearch",
    definition: {
      fields: [
        { type: "vector", path: "embedding2", numDimensions: 768, similarity: "cosine", quantization },
        { type: "filter", path: "category" },
      ],
    },
  };
}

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
  multimodalIndex("multimodal", "scalar"),
  multimodalIndex("multimodal_float", "none"),
];

function validateDefinitions(indexes: Document[]) {
  for (const expected of catalogueIndexes) {
    const index = indexes.find(({ name }) => name === expected.name);
    if (!index) continue;
    const definition = index.latestDefinition;
    const fields = definition?.fields;
    const matches = expected.type === "vectorSearch"
      ? (index.type === undefined || index.type === "vectorSearch") &&
        Array.isArray(fields) && fields.length === expected.definition.fields.length &&
        expected.definition.fields.every((field: Document) => fields.some(actual => isDeepStrictEqual(field, actual)))
      : (index.type === undefined || index.type === "search") &&
        isDeepStrictEqual(definition?.mappings, expected.definition.mappings);
    if (!matches) throw Error("Unexpected search index definition: " + expected.name);
  }
}

export function catalogueIndexesReady(indexes: Document[]) {
  validateDefinitions(indexes);
  return catalogueIndexes.every(({ name }) => indexes.some(index =>
    index.name === name && index.status === "READY" && index.queryable === true));
}

export async function ensureCatalogueIndexes(products: Collection<Product>) {
  const existing = await products.listSearchIndexes().toArray();
  validateDefinitions(existing);
  for (const index of catalogueIndexes) {
    if (!existing.some(({ name }) => name === index.name)) await products.createSearchIndex(index);
  }
}
