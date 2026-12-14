import { products, inventory } from "./db.ts";
import type { ClientSession, Filter } from "mongodb";
import { validSku, type Stock } from "./model.ts";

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


export function adjustStock(filter: Filter<Stock>, available: number, held: number, session: ClientSession) {
  // BSON encodes negative zero as a double; inventory counters require int32.
  return inventory.updateOne(filter, {
    $inc: { available: available === 0 ? 0 : available, held: held === 0 ? 0 : held },
  }, { session });
}
