"use server";

import { current } from "@/lib/auth";
import { validCategory } from "@/lib/catalogue";
import { imageSearch, normalizeImage } from "@/lib/image-search";
import { qaEnabled } from "@/lib/assistant/qa-contract";

export type ImageSearchState = { error?: "auth" | "invalid" | "unavailable"; results?: Awaited<ReturnType<typeof imageSearch>> };

export async function searchImage(_previous: ImageSearchState, form: FormData): Promise<ImageSearchState> {
  if (!qaEnabled()) return { error: "unavailable" };
  const buyer = await current("buyer");
  if (!buyer) return { error: "auth" };
  const file = form.get("image"), category = form.get("category") ?? "";
  if (!(file instanceof File) || (category !== "" && !validCategory(category))) return { error: "invalid" };
  let jpeg: Buffer;
  try { jpeg = await normalizeImage(file); } catch { return { error: "invalid" }; }
  try { return { results: await imageSearch(jpeg, buyer._id, category || undefined) }; }
  catch { return { error: "unavailable" }; }
}
