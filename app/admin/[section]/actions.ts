"use server";

import { revalidatePath } from "next/cache";
import { manage } from "../../../lib/admin-manage";
import { current } from "../../../lib/auth";

export async function runManage(_: unknown, form: FormData) {
  if (!await current("admin") || !(form instanceof FormData)) return "conflict";
  const status = await manage(form);
  if (status === "done") revalidatePath("/admin/[section]", "page");
  return status;
}
