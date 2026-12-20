"use server";

import { current } from "../../lib/auth";
import { addLine } from "../../lib/purchases";
import { qaEnabled } from "../../lib/assistant/qa-contract";

export async function addAssistantLine(sku: string) {
  const buyer = qaEnabled() && await current("buyer");
  return buyer ? addLine(buyer._id, sku) : false;
}
