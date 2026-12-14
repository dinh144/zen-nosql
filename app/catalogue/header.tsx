import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import type { Language } from "./display";
import type { Category } from "../../lib/model";

export type Filters = { lang: Language; theme: "light" | "dark"; category: Category };

export function CatalogueHeader({ query, sku, peer }: { query: Filters; sku?: string; peer?: string }) {
  const dark = query.theme === "dark";
  const vi = query.lang === "vi";
  const studio = { pathname: "/", query: { theme: query.theme, lang: query.lang } };
  const here = sku ? "/products/" + encodeURIComponent(sku) : "/catalogue";
  return (
    <header className="dir-g-header">
      <Link href={studio} className="dir-g-brand" aria-label="zen Studio">
        <img src="/brand/mark.svg" alt="" /><span>zen</span>
      </Link>
      <nav aria-label={vi ? "Điều hướng Studio" : "Studio navigation"}>
        <Link href={studio}>{vi ? "Về Studio" : "Back to Studio"}</Link>
        <Link href={{ pathname: "/catalogue", query }} aria-current={sku ? undefined : "page"}>
          {vi ? "Danh mục" : "Catalogue"}
        </Link>
      </nav>
      <Link href={{ pathname: here, query: { ...query, ...(peer ? { with: peer } : {}), theme: dark ? "light" : "dark" } }}
        className="dir-g-icon" aria-label={dark ? (vi ? "Giao diện sáng" : "Light theme") : (vi ? "Giao diện tối" : "Dark theme")}>
        {dark ? <Sun /> : <Moon />}
      </Link>
    </header>
  );
}
