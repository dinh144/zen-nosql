import type { Product } from "../model.ts";

export const qaEnabled = () => process.env.ZEN_CATALOGUE_QA === "1";

export type Citation = Pick<Product, "_id" | "name" | "category" | "attributes"> & {
  seller: string;
  image?: string;
  variants: { sku: string; price: number; available: number | null }[];
};
