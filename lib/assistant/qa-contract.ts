import { categories, features, labels, type Category, type Product } from "../model.ts";

export const qaEnabled = () => process.env.ZEN_CATALOGUE_QA === "1";
export const catalogueCopy = {
  vi: {
    insufficient: "Không đủ thông tin để trả lời câu hỏi này.",
    found: "Đây là thông tin có trong danh mục cho câu hỏi của bạn.",
    signIn: "Bạn cần đăng nhập để hỏi danh mục.",
    tooLong: "Câu hỏi quá dài.",
    invalid: "Hãy chọn danh mục và nhập câu hỏi.",
    limited: "Bạn đã hết lượt hỏi trong giờ này.",
  },
  en: {
    insufficient: "There is not enough information to answer this question.",
    found: "Here is what the catalogue says about your question.",
    signIn: "Sign in to ask about the catalogue.",
    tooLong: "The question is too long.",
    invalid: "Choose a category and enter a question.",
    limited: "You have reached your hourly question limit.",
  },
};
export const insufficient = catalogueCopy.vi.insufficient;

export type Citation = Pick<Product, "_id" | "name" | "category" | "attributes"> & {
  seller: string;
  image?: string;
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

const words = (text: string) => text.toLowerCase().normalize("NFD")
  .replace(/\p{M}/gu, "").replace(/đ/g, "d").match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];

const queryWords = new Set(words(
  "cho toi minh xem tim hay co nao cac mot san pham trong ket qua tim kiem danh muc cua ve " +
  "la voi va duoc bao nhieu gia ma sku kich thuoc chieu rong sau be mat mau kieu " +
  "which show me find list what is are the a an of for with and price cost stock available sku finish width depth",
));

function matchingVariants(item: Citation, category: Category, question: string) {
  if (item.category !== category) return [];
  const query = words(question);
  const feature = features[category];
  if (query.some((word) => word === "rong" || word === "width") &&
      (feature !== "width" || !item.attributes.width)) return [];
  if (query.some((word) => word === "sau" || word === "depth") &&
      (feature !== "depth" || !item.attributes.depth)) return [];
  const topic = new Set(words(labels[category].join(" ")));
  const asksStock = /\b(ton kho|con hang|in stock|available)\b/.test(query.join(" "));
  const budget = /\b(duoi|under) (\d+) (dong|vnd)\b/.exec(query.join(" "));
  const constraints = words(query.join(" ")
    .replace(/\b(ton kho|con hang|in stock|available)\b/g, "")
    .replace(/\b(duoi|under) \d+ (dong|vnd)\b/g, ""));
  const qualifiers = constraints.filter((word) => !queryWords.has(word) && !topic.has(word));
  const attributes = new Set(words(
    [item.attributes.finish, item.attributes[features[category]]].filter(Boolean).join(" "),
  ));
  // All hard conditions must hold for one variant, including exact SKU when supplied.
  return item.variants.filter((variant) => {
    const sku = variant.sku.toLowerCase();
    return (!asksStock || (variant.available ?? 0) > 0) &&
      (!budget || variant.price < Number(budget[2])) &&
      qualifiers.every((word) => attributes.has(word) || sku === word);
  });
}

export function groundedAnswer(raw: unknown, evidence: Citation[], category: Category, question: string, locale: "vi" | "en" = "vi") {
  const abstain = { answer: catalogueCopy[locale].insufficient, citations: [] as Citation[] };
  if (!raw || typeof raw !== "object" || !("indices" in raw) ||
      Object.keys(raw).length !== 1 || !Array.isArray(raw.indices) ||
      raw.indices.length < 1 || raw.indices.length > 3 ||
      new Set(raw.indices).size !== raw.indices.length ||
      !raw.indices.every((index) => Number.isInteger(index) && index >= 0 && index < evidence.length))
    return abstain;
  const citations: Citation[] = [...new Map<string, Citation>(raw.indices.map((index: number) => [evidence[index]._id, evidence[index]])).values()];
  const matches = citations.map((item) => ({
    ...item, variants: matchingVariants(item, category, question),
  }));
  if (matches.some((item) => !item.variants.length)) return abstain;
  return {
    answer: catalogueCopy[locale].found,
    citations: matches,
  };
}
