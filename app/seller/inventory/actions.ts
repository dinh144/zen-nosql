"use server";

import { revalidatePath } from "next/cache";
import { current } from "../../../lib/auth";
import { createProduct, deleteProduct, updateProduct } from "../../../lib/seller-products";
import { changeAvailable } from "../../../lib/stock";

export async function saveStock(_: unknown, form: FormData) {
  const seller = await current("seller");
  if (!seller || !(form instanceof FormData)) return "conflict";
  const status = await changeAvailable(seller._id, form);
  if (status !== "invalid") revalidatePath("/seller/inventory");
  return status;
}

export async function addProduct(_: unknown, form: FormData) {
  const seller = await current("seller");
  if (!seller || !(form instanceof FormData)) return { status: "conflict" as const };
  const result = await createProduct(seller._id, form);
  if (result.status === "created") revalidatePath("/seller/inventory");
  return result;
}

export async function saveProduct(_: unknown, form: FormData) {
  const seller = await current("seller");
  if (!seller || !(form instanceof FormData)) return "conflict";
  const status = await updateProduct(seller._id, form);
  if (status === "saved") revalidatePath("/seller/inventory");
  return status;
}

export async function removeProduct(_: unknown, form: FormData) {
  const seller = await current("seller");
  if (!seller || !(form instanceof FormData)) return "conflict";
  const status = await deleteProduct(seller._id, form.get("id"));
  if (status === "deleted") revalidatePath("/seller/inventory");
  return status;
}
