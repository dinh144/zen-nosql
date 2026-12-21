import { client, inventory, products, sellers } from "./db.ts";
import { productCreateInput, productEditInput } from "./forms/commerce.ts";
import { formFields } from "./forms/fields.ts";
import { labels, type Category, type Product } from "./model.ts";
import { portraitStyles } from "./portraits.ts";
import { studioSampleIds } from "./search.ts";

// Keyword search reads the description, so it carries the same facts as the seeded catalogue.
function describe(category: Category, name: string, shop: string, attributes: Product["attributes"]) {
  return [...labels[category], name, "·", shop, "·", Object.values(attributes).join(" · ")].join(" ");
}

export async function createProduct(seller: string, form: FormData) {
  const parsed = productCreateInput().safeParse(formFields(form, ["style", "name", "price", "available"]));
  const style = parsed.success && portraitStyles.find(({ image }) => image === parsed.data.style);
  if (!parsed.success || !style) return { status: "invalid" as const };
  const shop = await sellers.findOne({ _id: seller });
  if (!shop) return { status: "conflict" as const };
  const { name, price, available } = parsed.data;
  const { category, attributes, image } = style;
  const sku = "N" + crypto.randomUUID().slice(0, 13).toUpperCase();
  await client.withSession(session => session.withTransaction(async () => {
    // shortcut: no embedding2, so only keyword search finds it until the next `pnpm index`.
    await products.insertOne({
      _id: sku, seller, name, category, attributes, images: [image],
      description: describe(category, name, shop.name, attributes), variants: [{ sku, price }],
    }, { session });
    await inventory.insertOne({ _id: sku, available, held: 0 }, { session });
  }));
  return { status: "created" as const, sku };
}

export async function updateProduct(seller: string, form: FormData) {
  const parsed = productEditInput().safeParse(formFields(form, ["sku", "name", "price"]));
  if (!parsed.success) return "invalid";
  const { sku, name, price } = parsed.data;
  const [product, shop] = await Promise.all([
    products.findOne({ seller, "variants.sku": sku }, { projection: { category: 1, attributes: 1 } }),
    sellers.findOne({ _id: seller }),
  ]);
  if (!product || !shop) return "conflict";
  const result = await products.updateOne(
    { _id: product._id, seller, "variants.sku": sku },
    { $set: { name, description: describe(product.category, name, shop.name, product.attributes), "variants.$.price": price } },
  );
  return result.matchedCount ? "saved" : "conflict";
}

export async function deleteProduct(seller: string, id: unknown) {
  if (typeof id !== "string") return "conflict";
  if (studioSampleIds.includes(id)) return "sample";
  return client.withSession(session => session.withTransaction(async () => {
    const product = await products.findOneAndDelete({ _id: id, seller }, { session, projection: { variants: 1 } });
    if (!product) return "conflict";
    const skus = product.variants.map(({ sku }) => sku);
    await inventory.deleteMany({ _id: { $in: skus }, held: 0 }, { session });
    // A held order must be able to return or settle its units, so its stock record has to stay.
    if (await inventory.countDocuments({ _id: { $in: skus } }, { session, limit: 1 })) {
      await session.abortTransaction();
      return "held";
    }
    return "deleted";
  }));
}
