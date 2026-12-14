import { current } from "../../lib/auth";
import { Navigation } from "../navigation";
import type { Language } from "./display";
import type { Category } from "../../lib/model";

export type Filters = { lang: Language; theme: "light" | "dark"; category: Category };

export async function CatalogueHeader({ query, sku, peer }: { query: Filters; sku?: string; peer?: string }) {
  return <Navigation role={(await current())?.role} path={sku ? "/products/" + encodeURIComponent(sku) : "/catalogue"}
    params={query} filters={{ category: query.category, ...(peer ? { with: peer } : {}) }} />;
}
