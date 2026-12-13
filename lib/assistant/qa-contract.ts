import { categories, type Category, type Product } from "../model.ts";

export const qaEnabled = () => process.env.ZEN_CATALOGUE_QA === "1";
export const insufficient = "Không đủ thông tin để trả lời câu hỏi này.";

export type Citation = Pick<Product, "_id" | "name" | "category" | "attributes"> & {
  seller: string;
  variants: { sku: string; price: number; available: number | null }[];
};

export function parseQuestion(value: unknown) {
  if (!value || typeof value !== "object" || !("question" in value) || !("category" in value))
    return null;
  const { question, category } = value;
  if (Object.keys(value).length !== 2 || typeof question !== "string" ||
      !question.trim() || question.length > 400 || !categories.includes(category as Category))
    return null;
  return { question: question.trim(), category: category as Category };
}

export function groundedAnswer(raw: unknown, evidence: Citation[]) {
  const abstain = { answer: insufficient, citations: [] as Citation[] };
  if (!raw || typeof raw !== "object" || !("indices" in raw) ||
      Object.keys(raw).length !== 1 || !Array.isArray(raw.indices) ||
      raw.indices.length < 1 || raw.indices.length > 3 ||
      new Set(raw.indices).size !== raw.indices.length ||
      !raw.indices.every((index) => Number.isInteger(index) && index >= 0 && index < evidence.length))
    return abstain;
  return {
    answer: "Đây là thông tin có trong danh mục cho câu hỏi của bạn.",
    citations: raw.indices.map((index: number) => evidence[index]),
  };
}
