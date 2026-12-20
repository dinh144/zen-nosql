"use server";

import { current } from "../../lib/auth";
import { addLine } from "../../lib/purchases";
import { qaEnabled } from "../../lib/assistant/qa-contract";
import { revalidatePath } from "next/cache";

export async function addAssistantLine(sku: string) {
  const buyer = qaEnabled() && await current("buyer");
  const added = buyer ? await addLine(buyer._id, sku) : false;
  if (added) revalidatePath("/cart");
  return added;
}
