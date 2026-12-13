import { client, db, users } from "./db.ts";
import { categories } from "./model.ts";
const str = { bsonType: "string", minLength: 1 };
const count = { bsonType: "int", minimum: 0 };
const positive = { ...count, minimum: 1 };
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
const variant = { sku: str, price: positive };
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
  products: object({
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
  }),
  inventory: object({ _id: str, available: count, held: count }),
  carts: object({ _id: str, lines }),
  orders: object({
    _id: str,
    buyer: str,
    state: { enum: ["held", "paid", "shipped", "cancelled"] },
    created: date,
    lines,
    total: { bsonType: ["int", "long", "double"], minimum: 1, multipleOf: 1 },
  }),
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
  aiUsage: object({
    _id: str,
    buyer: str,
    model: str,
    input: count,
    output: count,
    costUSD: { bsonType: ["double", "int"], minimum: 0 },
    created: date,
  }),
};
try {
  const existing = await db.listCollections().toArray();
  for (const [name, $jsonSchema] of Object.entries(schemas)) {
    const validator = { $jsonSchema };
    if (existing.some((c) => c.name === name))
      await db.command({ collMod: name, validator });
    else await db.createCollection(name, { validator });
  }
  await users.createIndex({ email: 1 }, { unique: true });
  await users.createIndex({ session: 1 }, { unique: true, sparse: true });
  console.log("Validated", Object.keys(schemas).length, "collections");
} finally {
  await client.close();
}
