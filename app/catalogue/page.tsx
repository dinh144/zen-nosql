import { notFound } from "next/navigation";
import { connection } from "next/server";
import { qaEnabled } from "../../lib/assistant/qa-contract";
import { current } from "../../lib/auth";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import CatalogueQuestion from "./question";
import "../dir-g.css";

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ theme?: string; lang?: string }> }) {
  await connection();
  if (!qaEnabled()) notFound();
  const buyer = await current("buyer");
  const { theme, lang } = await searchParams;
  const dark = theme === "dark";
  const locale = lang === "en" ? "en" : "vi";
  const t = (vi: string, en: string) => locale === "en" ? en : vi;
  const query = { lang: locale, ...(dark && { theme: "dark" }) };
  return (
    <main className="dir-g" lang={locale} data-theme={dark ? "dark" : "light"} data-view="catalogue">
      <header className="dir-g-header">
        <Link href={{ pathname: "/", query }} className="dir-g-brand" aria-label="zen Studio">
          <img src="/brand/mark.svg" alt="" /><span>zen</span>
        </Link>
        <nav aria-label={t("Điều hướng Studio", "Studio navigation")}>
          <Link href={{ pathname: "/", query }}>{t("Về Studio", "Back to Studio")}</Link>
          <Link href={{ pathname: "/catalogue", query }} aria-current="page">{t("Danh mục", "Catalogue")}</Link>
        </nav>
        <Link href={{ pathname: "/catalogue", query: { lang: locale, ...(!dark && { theme: "dark" }) } }}
          className="dir-g-icon" aria-label={dark ? t("Giao diện sáng", "Light theme") : t("Giao diện tối", "Dark theme")}
          scroll={false}>{dark ? <Sun /> : <Moon />}</Link>
      </header>
      <div className="dir-g-shell">
        <div className="dir-g-page-title">
          <h1>{t("Hỏi về sản phẩm", "Ask about products")}</h1>
          <p>{t("Tra cứu giá, mã sản phẩm và thông số trong danh mục của zen.", "Look up prices, SKUs and specifications in the zen catalogue.")}</p>
        </div>
        {buyer ? <CatalogueQuestion locale={locale} /> :
          <p className="dir-g-panel dir-g-question">{t("Đăng nhập bằng tài khoản người mua để hỏi về sản phẩm.", "Sign in with a buyer account to ask about products.")}</p>}
      </div>
    </main>
  );
}
