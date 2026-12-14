import { z } from "zod";
import { categories, skuPattern } from "../model.ts";

export type FormLocale = "vi" | "en";
export const message = (locale: FormLocale, vi: string, en: string) => locale === "en" ? en : vi;
export const int32Max = 2147483647;

// Only read declared controls. Duplicate controls remain arrays so scalar schemas reject them.
export function formFields<K extends string>(form: unknown, keys: readonly K[]) {
  const data = form instanceof FormData ? form : null;
  return Object.fromEntries(keys.map(key => {
    const values = data?.getAll(key) ?? [];
    return [key, values.length > 1 ? values : values[0]];
  })) as Record<K, unknown>;
}

export const sku = (error: string) => z.string({ error }).regex(skuPattern, { error });
export const category = (error: string) => z.enum(categories, { error });
export const trimmedText = (max: number, error: string) =>
  z.string({ error }).max(max, { error }).trim().min(1, { error });
export const count = (min: number, error: string) => z.string({ error })
  .regex(/^(0|[1-9]\d{0,9})$/, { error })
  .refine(value => Number(value) >= min && Number(value) <= int32Max, { error });
