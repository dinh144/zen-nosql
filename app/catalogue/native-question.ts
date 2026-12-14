"use server";

import { current } from "@/lib/auth";
import { catalogueAnswer } from "@/lib/assistant/qa";
import { asksPrice, catalogueCopy, parseQuestion, qaEnabled } from "@/lib/assistant/qa-contract";
import { formFields } from "@/lib/forms/fields";

// Progressive enhancement for the same buyer-only question form without client fetch.
export async function nativeQuestion(language: string, _previous: unknown, form: FormData) {
  const locale = language === "en" ? "en" : "vi";
  const copy = catalogueCopy[locale];
  const fallback = (answer: string) => ({ answer, citations: [], hybrid: false, priceQuestion: false });
  if (!qaEnabled()) return fallback(copy.insufficient);
  const user = await current("buyer");
  if (!user) return fallback(copy.signIn);
  const input = parseQuestion(formFields(form, ["category", "question"]), locale);
  if (!input) return fallback(copy.invalid);
  try {
    const result = await catalogueAnswer(user._id, input.category, input.question, locale);
    return result ? { ...result, priceQuestion: asksPrice(input.question) } : fallback(copy.limited);
  } catch {
    return fallback(copy.insufficient);
  }
}
