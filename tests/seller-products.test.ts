import { access } from "node:fs/promises";
import { afterAll, expect, test } from "vitest";
import { client, inventory, products, sellers } from "../lib/db.ts";
import { portraitStyles } from "../lib/portraits.ts";
import { createProduct, deleteProduct, updateProduct } from "../lib/seller-products.ts";
import { categories } from "../lib/model.ts";

afterAll(() => client.close());

const data = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
};

test("every product style has an image and every category has a style", async () => {
  await Promise.all(portraitStyles.map(({ image }) => access("public" + image)));
  expect(new Set(portraitStyles.map(({ category }) => category))).toEqual(new Set(categories));
  expect(new Set(portraitStyles.map(({ image }) => image)).size).toBe(portraitStyles.length);
});

test("a seller creates, edits and deletes only their own products", async () => {
  const seller = crypto.randomUUID();
  const style = portraitStyles.find(({ category }) => category === "mouse")!.image;
  const valid = { style, name: "  Chuột thử  ", price: "150000", available: "3" };
  await sellers.insertOne({ _id: seller, name: "Góc Thử" });
  try {
    for (const bad of [{ style: "/desk.webp" }, { name: " " }, { name: "x".repeat(81) }, { price: "0" }, { price: "1.5" }, { available: "-1" }])
      expect((await createProduct(seller, data({ ...valid, ...bad }))).status).toBe("invalid");
    expect((await createProduct("no-shop", data(valid))).status).toBe("conflict");
    expect(await products.countDocuments({ seller })).toBe(0);

    const { sku } = await createProduct(seller, data(valid)) as { sku: string };
    expect(await products.findOne({ _id: sku })).toMatchObject({ seller, name: "Chuột thử", category: "mouse", images: [style], variants: [{ sku, price: 150000 }] });
    expect(await inventory.findOne({ _id: sku })).toEqual({ _id: sku, available: 3, held: 0 });

    const edit = { sku, name: "Chuột mới", price: "175000" };
    expect(await updateProduct("other", data(edit))).toBe("conflict");
    expect(await updateProduct(seller, data({ ...edit, price: "0" }))).toBe("invalid");
    expect(await updateProduct(seller, data(edit))).toBe("saved");
    const saved = await products.findOne({ _id: sku });
    expect(saved).toMatchObject({ name: "Chuột mới", variants: [{ sku, price: 175000 }] });
    expect(saved?.description).toContain("Chuột mới");

    expect(await deleteProduct("other", sku)).toBe("conflict");
    await inventory.updateOne({ _id: sku }, { $set: { available: 2, held: 1 } });
    expect(await deleteProduct(seller, sku)).toBe("held");
    expect(await products.countDocuments({ _id: sku })).toBe(1);
    expect(await inventory.findOne({ _id: sku })).toEqual({ _id: sku, available: 2, held: 1 });
    await inventory.updateOne({ _id: sku }, { $set: { available: 3, held: 0 } });
    expect(await deleteProduct(seller, sku)).toBe("deleted");
    expect(await products.countDocuments({ _id: sku })).toBe(0);
    expect(await inventory.countDocuments({ _id: sku })).toBe(0);
    expect(await deleteProduct(seller, sku)).toBe("conflict");
    expect(await deleteProduct(seller, { $ne: null })).toBe("conflict");
  } finally {
    const owned = await products.distinct("_id", { seller });
    await inventory.deleteMany({ _id: { $in: owned } });
    await products.deleteMany({ seller });
    await sellers.deleteOne({ _id: seller });
  }
});

test("products used by the Studio sample cannot be deleted", async () => {
  const { seller } = (await products.findOne({ _id: "P0" }))!;
  expect(await deleteProduct(seller, "P0")).toBe("sample");
  expect(await products.countDocuments({ _id: "P0" })).toBe(1);
});
