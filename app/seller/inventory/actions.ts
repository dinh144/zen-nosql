"use server";

import { revalidatePath } from "next/cache";
import { current } from "../../../lib/auth";
import { changeAvailable } from "../../../lib/stock";

export async function saveStock(_: unknown, form: FormData) {
  const seller = await current("seller");
  if (!seller || !(form instanceof FormData)) return "conflict";
  const status = await changeAvailable(seller._id, form);
  if (status !== "invalid") revalidatePath("/seller/inventory");
  return status;
}
