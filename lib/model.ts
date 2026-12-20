export const labels = {
  lamp: ["Đèn bàn", "Lamp"],
  stand: ["Kệ màn hình", "Monitor shelf"],
  headphones: ["Tai nghe", "Headphones"],
  keyboard: ["Bàn phím", "Keyboard"],
  mouse: ["Chuột", "Mouse"],
  chair: ["Ghế", "Chair"],
  desk: ["Bàn", "Desk"],
  shelf: ["Kệ", "Shelf"],
  plant: ["Cây", "Plant"],
  mat: ["Thảm", "Mat"],
};
export type Category = keyof typeof labels;
export const categories = Object.keys(labels) as Category[];
export type Role = "buyer" | "seller" | "admin";
export type Account = { _id: string; email: string; role: Role };
export type User = Account & {
  hash?: string;
  session?: string;
  expires?: Date;
};
// Shared with MongoDB. Keep each SKU a single, URL-safe path segment after encoding.
export const skuPattern = /^[\p{L}\p{N}_-][\p{L}\p{M}\p{N}_.+ -]{0,63}(?<! )(?![\s\S])/u;
export function validSku(value: unknown): value is string {
  return typeof value === "string" && skuPattern.test(value);
}
export type Variant = { sku: string; price: number };
export type Product = {
  embedding?: number[];
  embedding2?: number[];
  _id: string;
  seller: string;
  name: string;
  description: string;
  category: Category;
  attributes: Record<string, string>;
  images: string[];
  variants: Variant[];
};
export type Stock = { _id: string; available: number; held: number };
export type Line = Variant & {
  qty: number;
  name: string;
  category: Category;
  seller: string;
  image: string;
};
export type Cart = { _id: string; revision: string; lines: Line[] };
export type Order = {
  _id: string;
  buyer: string;
  state: "held" | "paid" | "cancelled" | "expired" | "shipped";
  stripeStarted?: boolean;
  stripeSession?: string;
  stripeRecoveryAfter?: string;
  stripeTest?: boolean;
  created: Date;
  lines: Line[];
  total: number;
};
export type Slot = {
  category: Category;
  box: number[];
  attributes: string;
  uncertain: boolean;
};
export type Scene = {
  _id: string;
  buyer: string;
  slots: Slot[];
  created: Date;
};
export const aiOperations = ["photo", "correction", "set-edit", "catalogue"] as const;
export type AiOperation = (typeof aiOperations)[number];
export type UsageOperation = AiOperation | "comparison" | "index";
export type Usage = {
  cacheHit?: boolean;
  unmetered?: boolean;
  admissions?: { ticket: string; at: Date }[];
  operation?: UsageOperation;
  _id: string;
  buyer: string;
  model: string;
  input: number;
  output: number;
  costUSD: number;
  created: Date;
};
export const features: Record<Category, string> = {
  lamp: "shade",
  stand: "width",
  headphones: "fit",
  keyboard: "layout",
  mouse: "grip",
  chair: "back",
  desk: "depth",
  shelf: "tiers",
  plant: "species",
  mat: "surface",
};
