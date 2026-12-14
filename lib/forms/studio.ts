import { z } from "zod";
import { ambiguousSize } from "../set-edits.ts";
import { category, message, sku, trimmedText, type FormLocale } from "./fields.ts";
import { addSetInput } from "./commerce.ts";

export function photoFileInput(locale: FormLocale = "vi") {
  const error = message(locale, "Không đọc được ảnh. Thử lại với ảnh bàn làm việc dạng JPG, PNG hoặc WebP, tối đa 5 MB.",
    "We couldn’t read the photo. Try a JPG, PNG or WebP photo of your desk up to 5 MB.");
  return z.file({ error }).max(5000000, { error }).mime(["image/webp", "image/jpeg", "image/png"], { error });
}

export function photoUploadInput(locale: FormLocale = "vi") {
  const error = message(locale, "Ngôn ngữ không hợp lệ.", "Invalid language.");
  return z.object({
    file: photoFileInput(locale),
    language: z.string({ error }).optional().transform(value => value === "en" ? "en" as const : "vi" as const),
  }, { error });
}

export function slotsInput(locale: FormLocale = "vi") {
  const error = message(locale, "Chưa thể cập nhật bộ sản phẩm.", "We couldn’t update your set.");
  const coordinate = z.number({ error }).min(0, { error }).max(1, { error });
  return z.array(z.object({
    category: category(error),
    box: z.tuple([coordinate, coordinate, coordinate, coordinate], { error })
      .refine(([x1, y1, x2, y2]) => x1 < x2 && y1 < y2, { error }),
    attributes: trimmedText(160, error),
    uncertain: z.boolean({ error }),
  }, { error }), { error }).min(1, { error }).max(8, { error });
}

export function sceneCorrectionInput(locale: FormLocale = "vi") {
  const error = message(locale, "Chưa thể cập nhật bộ sản phẩm.", "We couldn’t update your set.");
  return z.object({
    id: z.string({ error }), slots: slotsInput(locale),
    remove: z.int({ error }).min(0, { error }).optional(),
  }, { error }).refine(value => value.remove === undefined || value.remove < value.slots.length,
    { error, path: ["remove"] });
}

const plannerError = (locale: FormLocale) => message(locale, "zen chưa xử lý được yêu cầu này. Vui lòng thử lại.",
  "zen couldn’t process this request. Please try again.");
const skus = (error: string) => z.array(sku(error), { error }).min(1, { error }).max(8, { error });
const budget = (error: string) => z.int({ error }).min(1000000, { error }).max(12000000, { error })
  .multipleOf(50000, { error });
const choice = (error: string) => z.enum(["cheaper", "replace"], { error });
const selection = (error: string) => ({
  sceneId: z.string({ error }).regex(/^[a-f0-9-]{36}$/, { error }).nullable(),
  selected: skus(error),
  pinned: z.array(z.boolean({ error }), { error }).max(8, { error }),
  budget: budget(error),
});
const matchesSelection = (value: { sceneId: string | null; selected: string[]; pinned: boolean[]; budget: number }) =>
  value.selected.length === value.pinned.length && value.budget <= (value.sceneId ? 12000000 : 5000000);

export function inlineSwapInput(locale: FormLocale = "vi") {
  const error = message(locale, "Chưa tìm được món thay thế phù hợp.", "No suitable replacement found.");
  return z.object({ ...selection(error), candidates: skus(error),
    slot: z.int({ error }).min(0, { error }), mode: choice(error),
  }, { error }).refine(value => matchesSelection(value) && value.slot < value.selected.length && !value.pinned[value.slot], { error });
}

export function textPlanInput(locale: FormLocale = "vi") {
  const error = plannerError(locale);
  return z.object({ ...selection(error),
    language: z.enum(["vi", "en"], { error }).optional(),
    request: trimmedText(300, error).refine(value => !ambiguousSize(value), { error }),
    candidates: z.array(skus(error), { error }).max(8, { error }),
  }, { error }).refine(value => matchesSelection(value) && value.candidates.length === value.selected.length, { error });
}

export function revisedBriefInput(maxBudget: number, locale: FormLocale = "vi") {
  const error = plannerError(locale);
  const slot = z.int({ error }).min(1, { error }).max(8, { error });
  const target = z.object({ slot, required: z.boolean({ error }), finish: z.string({ error }).nullable() }, { error });
  const command = z.discriminatedUnion("tool", [
    z.strictObject({ tool: z.literal("swap"), slot, mode: choice(error) }, { error }),
    z.strictObject({ tool: z.literal("search"), slot, query: trimmedText(80, error).pipe(z.string().regex(/^[\p{L}\p{M} -]+$/u, { error })) }, { error }),
    z.strictObject({ tool: z.literal("add_category"), category: category(error) }, { error }),
  ], { error });
  return z.object({
    targets: z.array(target, { error }).min(1, { error }).max(4, { error }),
    budget: budget(error).max(maxBudget, { error }),
    otherCommands: z.array(command, { error }).max(4, { error }),
  }, { error }).refine(value => value.targets.length + value.otherCommands.length <= 4 &&
    new Set(value.targets.map(item => item.slot)).size === value.targets.length, { error });
}

export function applyPreviewInput(locale: FormLocale = "vi") {
  const error = message(locale, "Giá hoặc tồn kho đã thay đổi. Hãy xem đề xuất mới.", "Prices or stock changed. Request a new preview.");
  return z.object({ ...selection(error), next: addSetInput(locale), limit: budget(error) }, { error })
    .refine(value => matchesSelection(value) && value.limit <= (value.sceneId ? 12000000 : 5000000) &&
      value.next.length >= value.selected.length &&
      value.selected.every((sku, i) => !value.pinned[i] || sku === value.next[i].sku), { error });
}
