import { products, inventory } from "./db.ts";

export function validSku(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(value);
}

export async function changeAvailable(seller: string, form: FormData) {
  const sku = form.get("sku");
  const counts = ["available", "held", "next"].map((name) => form.get(name));
  if (!validSku(sku) || counts.some((n) => typeof n !== "string" || !/^(0|[1-9]\d{0,9})$/.test(n)))
    return "invalid";
  const [available, held, next] = counts.map(Number);
  // Both the edit and a later release of every hold must fit the int validator.
  if (Math.max(available, next) + held > 2147483647 || available === next)
    return "invalid";
  if (!await products.findOne({ seller, "variants.sku": sku }, { projection: { _id: 1 } }))
    return "conflict";
  const result = await inventory.updateOne(
    { _id: sku, available, held },
    { $set: { available: next } },
  );
  return result.modifiedCount === 1 ? "saved" : "conflict";
}
