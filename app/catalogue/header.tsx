import { Navigation } from "../navigation";
import type { Language } from "./display";
import type { Category, Role } from "../../lib/model";

export type Filters = { lang: Language; theme: "light" | "dark" | "system"; category: Category };

export function CatalogueHeader({ query, sku, peer, role }: { query: Filters; sku?: string; peer?: string; role?: Role }) {
  return <Navigation role={role} path={sku ? "/products/" + encodeURIComponent(sku) : "/catalogue"}
    params={query} filters={{ category: query.category, ...(peer ? { with: peer } : {}) }} />;
}
