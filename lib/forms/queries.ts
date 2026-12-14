import { z } from "zod";
import { category, message, sku, trimmedText, type FormLocale } from "./fields.ts";

export function catalogueQuestionInput(locale: FormLocale = "vi") {
  const error = message(locale, "Hãy chọn danh mục và nhập câu hỏi.", "Choose a category and enter a question.");
  return z.strictObject({ category: category(error), question: trimmedText(400, error) }, { error });
}

export function productCompareInput(locale: FormLocale = "vi") {
  const error = message(locale, "Mã sản phẩm không hợp lệ.", "Invalid SKU.");
  return z.object({ sku: sku(error), with: sku(error).optional() }, { error })
    .refine(value => value.sku !== value.with, { error, path: ["with"] });
}

export function sellerPageInput(locale: FormLocale = "vi") {
  const error = message(locale, "Trang không hợp lệ.", "Invalid page.");
  return z.int({ error }).min(0, { error }).max(500, { error });
}

export function sellerInventoryInput(locale: FormLocale = "vi") {
  const error = message(locale, "Mã sản phẩm không hợp lệ.", "Invalid SKU.");
  return z.object({
    sku: z.string({ error }).trim().optional(),
    page: z.string({ error }).regex(/^[1-9]\d{0,2}$/, { error }).optional(),
  }, { error }).transform(value => ({
    sku: value.sku || undefined,
    page: value.sku ? 0 : Number(value.page ?? 1) - 1,
  })).refine(value => sellerPageInput(locale).safeParse(value.page).success,
    { error: message(locale, "Trang không hợp lệ.", "Invalid page."), path: ["page"] });
}

export function sellerSkuInput(locale: FormLocale = "vi") {
  return sku(message(locale, "Mã sản phẩm không hợp lệ.", "Invalid SKU."));
}

export function sellerCursorInput(locale: FormLocale = "vi") {
  const error = message(locale, "Trang đơn hàng không hợp lệ.", "Invalid order page.");
  return z.string({ error }).max(154, { error }).transform((value, ctx) => {
    const split = value.indexOf("~");
    const id = value.slice(split + 1);
    const date = value.slice(0, split);
    const created = new Date(date);
    if (split === 24 && id && Number.isFinite(+created) && created.toISOString() === date) return { created, id };
    ctx.addIssue({ code: "custom", message: error });
    return z.NEVER;
  });
}

export function sellerReceiptInput(locale: FormLocale = "vi") {
  const error = message(locale, "Mã đơn không hợp lệ.", "Invalid receipt ID.");
  return z.object({
    receipt: z.string({ error }).trim().transform(value => value.replace(/^#/, ""))
      .pipe(z.string().max(128, { error })).optional(),
    after: sellerCursorInput(locale).optional(),
  }, { error });
}

export const adminExcludeInput = z.unknown().optional().transform(value => value === "1");

export function adminWeekInput(today: string, locale: FormLocale = "vi") {
  const error = message(locale, "Nhập ngày hợp lệ không sau hôm nay (ngày/tháng/năm).",
    "Enter a valid date up to today (DD/MM/YYYY).");
  const end = z.string({ error }).regex(/^[1-9]\d{3}-\d\d-\d\d$/, { error })
    .refine(value => value <= today && Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value, { error });
  return z.object({ end: end.optional(), exclude: adminExcludeInput }, { error });
}

export function adminComparisonInput(locale: FormLocale = "vi") {
  const error = message(locale, "Chọn loại sản phẩm và nhập nhãn tìm kiếm.", "Choose a product category and enter a search label.");
  return z.object({ category: category(error), label: trimmedText(120, error) }, { error });
}
