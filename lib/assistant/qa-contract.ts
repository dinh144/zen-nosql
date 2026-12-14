import { categories, features, labels, type Category, type Product } from "../model.ts";

export const qaEnabled = () => process.env.ZEN_CATALOGUE_QA === "1";
export const catalogueCopy = {
  vi: {
    insufficient: "Không đủ thông tin để trả lời. Thử hỏi về giá, mã sản phẩm hoặc thông số.",
    found: "Đây là các sản phẩm phù hợp với câu hỏi của bạn.",
    signIn: "Đăng nhập bằng tài khoản người mua để hỏi về sản phẩm.",
    tooLong: "Vui lòng rút gọn câu hỏi còn tối đa 400 ký tự.",
    invalid: "Hãy chọn danh mục và nhập câu hỏi.",
    limited: "Đã đạt giới hạn câu hỏi mỗi giờ. Vui lòng thử lại sau.",
  },
  en: {
    insufficient: "There isn’t enough information to answer. Try asking about prices, SKUs or specifications.",
    found: "These products match your question.",
    signIn: "Sign in with a buyer account to ask about products.",
    tooLong: "Please shorten your question to 400 characters or fewer.",
    invalid: "Choose a category and enter a question.",
    limited: "Hourly question limit reached. Please try again later.",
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

const gridPhrase = /\b(?:(?:in )?(?:these|the) (?:search )?results|(?:trong )?(?:cac )?ket qua(?: tim kiem)?(?: nay)?)\b/;
export const refersToGrid = (question: string) => gridPhrase.test(words(question).join(" "));

const queryWords = new Set(words(
  "cho toi minh xem tim hay co nao cac mot san pham trong ket qua tim kiem danh muc cua ve " +
  "la voi va duoc bao nhieu gia ma sku kich thuoc chieu rong sau be mat mau kieu " +
  "which show me find list what is are the a an of for with and price prices cost costs stock available sku skus finish width depth",
));

function matchingVariants(item: Citation, category: Category, question: string) {
  if (item.category !== category) return [];
  const query = words(question).map(word => word === "wide" || word === "widths" ? "width" : word);
  const feature = features[category];
  if (query.some((word) => word === "rong" || word === "width") &&
      (feature !== "width" || !item.attributes.width)) return [];
  if (query.some((word) => word === "sau" || word === "depth") &&
      (feature !== "depth" || !item.attributes.depth)) return [];
  const topic = new Set(words(labels[category].join(" ")));
  if (category === "mouse") topic.add("mice");
  if (topic.has("shelf")) topic.add("shelves");
  if (query.includes("width")) topic.add("how");
  const text = query.join(" ");
  const asksStock = /\b(ton kho|con hang|in stock|available)\b/.test(text);
  const ceiling = /\b(?:duoi|under) (\d+) (?:dong|vnd)\b/g;
  const budgets = [...text.matchAll(ceiling)];
  for (let i = 1; i < budgets.length; i++) {
    const previous = budgets[i - 1];
    const connector = text.slice(previous.index + previous[0].length, budgets[i].index);
    if (connector !== " and " && connector !== " va ") return [];
  }
  const budget = Math.min(...budgets.map(match => Number(match[1])));
  const constraints = words(text
    .replace(gridPhrase, "")
    .replace(/\b(ton kho|con hang|in stock|available)\b/g, "")
    .replace(ceiling, ""));
  const qualifiers = constraints.filter((word) => !queryWords.has(word) && !topic.has(word));
  const attributes = new Set(words(
    [item.attributes.finish, item.attributes[features[category]]].filter(Boolean).join(" "),
  ));
  // All hard conditions must hold for one variant, including exact SKU when supplied.
  return item.variants.filter((variant) => {
    const sku = variant.sku.toLowerCase();
    return (!asksStock || (variant.available ?? 0) > 0) &&
      variant.price < budget &&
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
