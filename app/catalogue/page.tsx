import { pageTitle } from "../page-title";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { qaEnabled } from "../../lib/assistant/qa-contract";
import { current } from "../../lib/auth";
import { shopCards, cheapest, validCategory } from "../../lib/catalogue";
import { categories, features, labels } from "../../lib/model";
import CatalogueQuestion from "./question";
import CatalogueSignIn from "./sign-in";
import { CatalogueHeader, type Filters } from "./header";
import { attribute, priceFormatter } from "./display";
import "../dir-g.css";
import "./browse.css";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Danh mục sản phẩm", "Product catalogue");
}

export default async function Catalogue({ searchParams }: { searchParams: Promise<Partial<Filters>> }) {
  await connection();
  if (!qaEnabled()) notFound();
  const { theme, lang, category = "lamp" } = await searchParams;
  if (!validCategory(category)) notFound();
  const [account, products] = await Promise.all([
    current(), shopCards(category),
  ]);
  const vi = lang !== "en";
  const money = priceFormatter(!vi);
  const t = (viText: string, enText: string) => vi ? viText : enText;
  const query: Filters = { lang: vi ? "vi" : "en", theme: theme === "dark" ? "dark" : "light", category };
  const feature = features[category];
  return (
    <main className="dir-g" lang={query.lang} data-theme={query.theme} data-view="catalogue">
      <CatalogueHeader query={query} role={account?.role} />
      <div className="dir-g-shell">
        <div className="dir-g-page-title" data-browsing={account?.role !== "buyer"}>
          <h1>{t("Khám phá sản phẩm", "Browse products")}</h1>
          <p>{t("Tra cứu giá, mã sản phẩm và thông số trong danh mục của zen.", "Look up prices, SKUs and specifications in the zen catalogue.")}</p>
        </div>
        {account?.role === "buyer" && <section className="browse-ask" aria-labelledby="browse-ask-title">
          <h2 id="browse-ask-title">{t("Hỏi về sản phẩm", "Ask about products")}</h2>
          <CatalogueQuestion theme={query.theme} key={category} category={category} locale={query.lang} />
        </section>}
        <section className="browse" data-browsing={account?.role !== "buyer"} id="browse" aria-labelledby="browse-title">
          <div className="browse-heading">
            <h2 id="browse-title">{t("Sản phẩm trong danh mục", "Catalogue products")}</h2>
            <span>{t("Giá từ thấp đến cao", "Lowest price first")}</span>
          </div>
          <nav aria-label={t("Loại sản phẩm", "Product categories")}>
            {categories.map((item) => (
              <Link key={item} prefetch={false} aria-current={item === category ? "page" : undefined}
                href={{ pathname: "/catalogue", query: { ...query, category: item }, hash: "browse" }}>
                {labels[item][vi ? 0 : 1]}
              </Link>
            ))}
          </nav>
          {!products.length && <p>{t("Chưa có sản phẩm. Hãy chọn loại khác.", "No products yet. Try a different category.")}</p>}
          <div className="browse-grid">
            {products.map((product) => {
              const offer = cheapest(product);
              return (
                <Link className="dir-g-panel browse-card" key={offer.sku} prefetch={false}
                  href={{ pathname: "/products/" + encodeURIComponent(offer.sku), query }}>
                  <img src={product.images[0]} alt="" />
                  <span className="browse-heading"><strong>{product.name}</strong><ArrowUpRight aria-hidden="true" /></span>
                  <small className="browse-shop">{t("Cửa hàng", "Shop")} · {product.shop ?? t("Chưa rõ", "Unknown")}</small>
                  <span>{attribute(query.lang, "finish", product.attributes.finish)} · {attribute(query.lang, feature, product.attributes[feature])}</span>
                  <span className="browse-price"><b>{product.variants.length > 1 && t("Từ ", "From ")}{money(offer.price)}</b><small>{offer.sku}</small></span>
                </Link>
              );
            })}
          </div>
          <p className="browse-note">{t("Sản phẩm hư cấu. Ảnh chỉ để minh họa.", "Fictional products. Images are illustrative.")}</p>
          <p className="browse-note">{t(
            "MongoDB · Tối đa 12 sản phẩm theo chỉ mục loại và giá. Xem từng mã để kiểm tra số lượng còn lại.",
            "MongoDB · Up to 12 products using the category and price index. Open a SKU to check current stock.",
          )}</p>
        </section>
        {account?.role !== "buyer" && <section className="browse-ask browse-ask-guest dir-g-panel" aria-labelledby="browse-ask-title">
          <h2 id="browse-ask-title">{t("Hỏi về sản phẩm", "Ask about products")}</h2>
          <div className="browse-signin">
            <p>{t("Bạn có thể xem danh mục ngay. Để đặt câu hỏi, hãy đăng nhập bằng tài khoản người mua.",
              "Browse freely. Sign in as a buyer to ask a question.")}</p>
            <CatalogueSignIn {...query} />
          </div>
        </section>}
      </div>
    </main>
  );
}
