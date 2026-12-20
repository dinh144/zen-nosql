import type { Db } from "mongodb";
import { aiOperations, categories, features, skuPattern } from "./model.ts";
const str = { bsonType: "string", minLength: 1 };
const count = { bsonType: "int", minimum: 0 };
const positive = { ...count, minimum: 1 };
const slot = { ...positive, maximum: 8 };
const date = { bsonType: "date" };
const category = { enum: categories };
const object = (props: Record<string, unknown>, optional = {}) => ({
  bsonType: "object",
  required: Object.keys(props),
  properties: { ...props, ...optional },
  additionalProperties: false,
});
const list = (items: unknown, maxItems: number, minItems = 1) => ({
  bsonType: "array",
  items,
  minItems,
  maxItems,
});
const sku = { ...str, pattern: skuPattern.source };
const variant = { sku, price: positive };
const lines = list(
  object({
    ...variant,
    qty: positive,
    name: str,
    category,
    seller: str,
    image: str,
  }),
  50,
);
const schemas = {
  users: object(
    { _id: str, email: str, role: { enum: ["buyer", "seller", "admin"] } },
    { hash: str, session: str, expires: date },
  ),
  sellers: object({ _id: str, name: str }),
  products: {
    ...object(
      {
        _id: str,
        seller: str,
        name: str,
        description: str,
        category,
        attributes: {
          bsonType: "object",
          minProperties: 1,
          additionalProperties: str,
        },
        images: list(str, 8),
        variants: list(object(variant), 10),
      },
      {
        embedding: list({ bsonType: ["double", "int"] }, 256, 256),
        embedding2: list({ bsonType: ["double", "int"] }, 768, 768),
      },
    ),
    oneOf: categories.map((key) => ({
      properties: {
        category: { enum: [key] },
        attributes: { required: ["finish", features[key]] },
      },
    })),
  },
  inventory: object({ _id: sku, available: count, held: count }),
  carts: object({ _id: str, revision: str, lines }),
  orders: object({
    _id: str,
    buyer: str,
    state: { enum: ["held", "paid", "shipped", "cancelled", "expired"] },
    created: date,
    lines,
    total: { bsonType: ["int", "long", "double"], minimum: 1, multipleOf: 1 },
  }, { stripeStarted: { bsonType: "bool" }, stripeSession: str, stripeRecoveryAfter: str, stripeTest: { bsonType: "bool" } }),
  scenes: object({
    _id: str,
    buyer: str,
    created: date,
    slots: list(
      object({
        category,
        box: list(
          { bsonType: ["int", "double"], minimum: 0, maximum: 1 },
          4,
          4,
        ),
        attributes: str,
        uncertain: { bsonType: "bool" },
      }),
      8,
      0,
    ),
  }),
  studioIntents: object({
    _id: { bsonType: "string", pattern: "^[a-f0-9]{64}$" },
    expiresAt: date,
    commands: list({ oneOf: [
      object({ tool: { enum: ["keep"] }, slot }),
      object({ tool: { enum: ["swap"] }, slot, mode: { enum: ["cheaper", "replace"] } }),
      object({ tool: { enum: ["search"] }, slot, query: { ...str, maxLength: 80 } }),
      object({ tool: { enum: ["finish"] }, slot, finish: { ...positive, maximum: 24 }, required: { bsonType: "bool" } }),
      object({ tool: { enum: ["add_category"] }, category }),
      object({ tool: { enum: ["set_budget"] }, budget: { ...positive, minimum: 1000000, maximum: 12000000, multipleOf: 50000 } }),
    ] }, 5),
  }),
  aiUsage: object({
    _id: str,
    buyer: str,
    model: str,
    input: count,
    output: count,
    costUSD: { bsonType: ["double", "int"], minimum: 0 },
    created: date,
  }, { cacheHit: { bsonType: "bool" }, unmetered: { bsonType: "bool" }, operation: { enum: [...aiOperations, "comparison", "index"] }, admissions: list(object({ ticket: str, at: date }), 12, 0) }),
};
export async function applyDatabaseSchema(db: Db) {
  const existing = await db.listCollections().toArray();
  for (const [name, $jsonSchema] of Object.entries(schemas)) {
    const validator = { $jsonSchema };
    if (existing.some((c) => c.name === name))
      await db.command({ collMod: name, validator });
    else await db.createCollection(name, { validator });
  }
  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db.collection("users").createIndex({ session: 1 }, { unique: true, sparse: true });
  await db.collection("products").createIndex({ "variants.sku": 1 }, { unique: true });
  await db.collection("products").createIndex({ seller: 1, _id: 1 });
  await db.collection("products").createIndex({ category: 1, "variants.price": 1 });
  await db.collection("orders").createIndex({ "lines.seller": 1, created: -1 });
  await db.collection("orders").createIndex({ "lines.seller": 1, created: -1, _id: -1 });
  await db.collection("orders").createIndex({ buyer: 1, created: -1 });
  await db.collection("orders").createIndex({ created: -1, state: 1 });
  await db.collection("orders").createIndex(
    { created: 1 },
    { partialFilterExpression: { state: "held" }, name: "held_by_age" },
  );
  await db.collection("orders").createIndex(
    { created: 1, _id: 1 },
    { partialFilterExpression: { state: "held" }, name: "held_by_age_and_id" },
  );
  await db.collection("studioIntents").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection("aiUsage").createIndex({ created: -1 });
  await db.collection("scenes").createIndex({ buyer: 1, created: -1 });
  await db.collection("aiUsage").createIndex({ buyer: 1, operation: 1, created: -1 });
}

if (import.meta.main) {
  const { client, db } = await import("./db.ts");
  try {
    await applyDatabaseSchema(db);
    console.log("Validated", Object.keys(schemas).length, "collections");
  } finally {
    await client.close();
  }
}
