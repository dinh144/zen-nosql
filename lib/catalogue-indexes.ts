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

const requiredIndexes: SearchIndexDescription[] = [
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

export const semanticModel = "voyage-4-lite";
export const semanticIndex = {
  name: "semantic",
  type: "vectorSearch",
  definition: {
    fields: [
      { type: "autoEmbed", path: "description", modality: "text", model: semanticModel, numDimensions: 256, similarity: "cosine", quantization: "scalar" },
      { type: "filter", path: "category" },
    ],
  },
} satisfies SearchIndexDescription;

const semanticEnabled = process.env.ZEN_AUTOEMBED === "1";
export const catalogueIndexes = semanticEnabled ? [...requiredIndexes, semanticIndex] : requiredIndexes;

function validateDefinitions(indexes: Document[], expectedIndexes: SearchIndexDescription[]) {
  for (const expected of expectedIndexes) {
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
  validateDefinitions(indexes, requiredIndexes);
  return requiredIndexes.every(({ name }) => indexes.some(index =>
    index.name === name && index.status === "READY" && index.queryable === true));
}

export async function ensureCatalogueIndexes(products: Collection<Product>) {
  const existing = await products.listSearchIndexes().toArray();
  validateDefinitions(existing, requiredIndexes);
  for (const index of requiredIndexes) {
    if (!existing.some(({ name }) => name === index.name)) await products.createSearchIndex(index);
  }
  if (!semanticEnabled) return;

  try {
    if (existing.some(({ name }) => name === semanticIndex.name)) validateDefinitions(existing, [semanticIndex]);
    else await products.createSearchIndex(semanticIndex);
  } catch {
    console.warn("Optional semantic search index setup failed; continuing with required indexes.");
  }
}
