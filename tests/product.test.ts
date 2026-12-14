import { afterAll, expect, test } from "vitest";
import { skuPattern, validSku } from "../lib/model.ts";
import { client, inventory, products, sellers } from "../lib/db.ts";
import { offerQuery, productOffers } from "../lib/product.ts";

afterAll(() => client.close());

test("product lookup separates variants, handles missing records and preserves request order", async () => {
  const id = crypto.randomUUID();
  const a = id + "-A", b = id + "-B";
  try {
    await products.insertOne({
      _id: id, seller: id, name: "Test", category: "lamp", description: "Test",
      images: ["/item-0.webp"], attributes: { finish: "oak", shade: "cone" },
      variants: [{ sku: a, price: 2000 }, { sku: b, price: 3000 }],
    });
    await inventory.insertOne({ _id: a, available: 0, held: 2 });
    const [unknown, out] = (await productOffers(b, a))!;
    expect(unknown).toMatchObject({ sku: b, price: 3000, shop: null, available: null });
    expect(out).toMatchObject({ sku: a, price: 2000, available: 0 });
    expect(out).not.toHaveProperty("held");
    expect(out).not.toHaveProperty("seller");
    await sellers.insertOne({ _id: id, name: "Test shop" });
    expect((await productOffers(a))?.[0].shop).toBe("Test shop");
    expect(await productOffers(b, "G1")).toBeNull();
    expect(await productOffers(a, id)).toBeNull();
    expect(offerQuery(a, a)).toBeNull();
    expect(offerQuery("")).toBeNull();
    expect(offerQuery(a, [b] as unknown as string)).toBeNull();
    const { queryPlanner, stages } = await offerQuery(a, b)!.explain("executionStats");
    expect(JSON.stringify(queryPlanner ?? stages)).toContain("variants.sku_1");
  } finally {
    await sellers.deleteOne({ _id: id });
    await inventory.deleteOne({ _id: a });
    await products.deleteOne({ _id: id });
  }
});

test("MongoDB schema and application agree on addressable SKU strings", async () => {
  const codes = ["LAMP 01", "Đèn 02+", "G-1_L", "木".repeat(64), "木".repeat(65), "", " ", "lamp ", "..", "a/b", "a\nb"];
  const accepted = codes.slice(0, 4);
  expect(codes.filter(validSku)).toEqual(accepted);
  const rows = await products.aggregate<{ code: string }>([
    { $limit: 1 },
    { $project: { code: { $literal: codes } } },
    { $unwind: "$code" },
    { $match: { $jsonSchema: { properties: { code: { bsonType: "string", pattern: skuPattern.source } } } } },
  ]).toArray();
  expect(rows.map((row) => row.code)).toEqual(accepted);
});
