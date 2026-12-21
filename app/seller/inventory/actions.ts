"use server";

import { revalidatePath } from "next/cache";
import { productOwner } from "../../../lib/admin-manage";
import { current } from "../../../lib/auth";
import { createProduct, deleteProduct, updateProduct } from "../../../lib/seller-products";
import { changeAvailable } from "../../../lib/stock";

async function shopFor(form: FormData) {
  const account = await current();
  return account?.role === "seller" ? account._id : account?.role === "admin" ? productOwner(form) : null;
}

function refresh() {
  revalidatePath("/seller/inventory");
  revalidatePath("/admin/products");
}

export async function saveStock(_: unknown, form: FormData) {
  const seller = form instanceof FormData && await shopFor(form);
  if (!seller) return "conflict";
  const status = await changeAvailable(seller, form);
  if (status !== "invalid") refresh();
  return status;
}

export async function addProduct(_: unknown, form: FormData) {
  const seller = form instanceof FormData && await shopFor(form);
  if (!seller) return { status: "conflict" as const };
  const result = await createProduct(seller, form);
  if (result.status === "created") refresh();
  return result;
}

export async function saveProduct(_: unknown, form: FormData) {
  const seller = form instanceof FormData && await shopFor(form);
  if (!seller) return "conflict";
  const status = await updateProduct(seller, form);
  if (status === "saved") refresh();
  return status;
}

export async function removeProduct(_: unknown, form: FormData) {
  const seller = form instanceof FormData && await shopFor(form);
  if (!seller) return "conflict";
  const status = await deleteProduct(seller, form.get("id"));
  if (status === "deleted") refresh();
  return status;
}
