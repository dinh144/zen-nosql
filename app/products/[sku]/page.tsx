import { Button } from "../../../components/ui/button";
import { preferences } from "../../navigation";
import { Scene } from "../../theme";
import { pageTitle } from "../../page-title";
import { connection } from "next/server";
import Link from "next/link";
import Form from "next/form";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { qaEnabled } from "../../../lib/assistant/qa-contract";
import { current } from "../../../lib/auth";
import CatalogueSignIn from "../../catalogue/sign-in";
import { categoryProducts } from "../../../lib/catalogue";
import { categories, features, labels } from "../../../lib/model";
import { productOffers } from "../../../lib/product";
import { CatalogueHeader, type Filters } from "../../catalogue/header";
import { attribute, attributeLabels, priceFormatter } from "../../catalogue/display";
import "../../dir-g.css";
import "../../catalogue/browse.css";
import "./product.css";

export async function generateMetadata({ params, searchParams }: {
  params: Promise<{ sku: string }>; searchParams: Promise<{ lang?: string; with?: string }>;
}) {
  const [{ sku }, query] = await Promise.all([params, searchParams]);
  const code = typeof sku === "string" ? sku.slice(0, 64) : "";
  const title = query.with ? ["So sánh sản phẩm", "Compare offers"] : ["Sản phẩm", "Product"];
  return pageTitle(query, title[0] + " " + code, title[1] + " " + code);
}

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ sku: string }>;
  searchParams: Promise<{ lang?: string; theme?: string; with?: string }>;
}) {
  await connection();
  if (!qaEnabled()) notFound();
  const { sku: segment } = await params;
  let sku: string;
  try {
    sku = decodeURIComponent(segment);
  } catch {
    notFound();
  }
  const { lang, theme, with: peer } = await searchParams;
  const [offers, account] = await Promise.all([productOffers(sku, peer), current()]);
  if (!offers) notFound();
  const [first, second] = offers;
  const { category } = first;
  const vi = lang !== "en";
  const money = priceFormatter(!vi);
  const t = (viText: string, enText: string) => vi ? viText : enText;
  const query: Filters = { category, ...preferences({ lang, theme }) };
  const choices = new Map<string, string>();
  for (const item of await categoryProducts(category).toArray()) {
    for (const v of item.variants) choices.set(v.sku, item.name);
  }
  for (const offer of offers) {
    for (const sibling of offer.siblings) choices.set(sibling, offer.name);
  }
  choices.delete(sku);
  const specs = ["finish", features[category]];
  const sameSpecs = second && specs.every((key) => first.attributes[key] === second.attributes[key]);
  const delta = second && second.price - first.price;
  const path = "/products/" + encodeURIComponent(sku);
  return (
    <Scene className="dir-g" lang={query.lang} data-view="catalogue">
      <CatalogueHeader query={query} sku={sku} peer={peer} role={account?.role} />
      <div className="dir-g-shell offer-view">
        <div className="browse-heading">
          <Link className="offer-back" href={{ pathname: "/catalogue", query, hash: "browse" }}>
            <ArrowLeft />{labels[category][vi ? 0 : 1]}
          </Link>
          {!account && <CatalogueSignIn {...query} secondary />}
        </div>
        <div className="offer-heading">
          <h1>{second ? t("So sánh sản phẩm", "Compare offers") : first.name}</h1>
        </div>
        {second && <div className="offer-delta">
          <strong>{delta === 0 ? t("Cùng giá", "Same price") : t(second.sku + (delta > 0 ? " đắt hơn " : " rẻ hơn ") + money(Math.abs(delta)),
            second.sku + " costs " + money(Math.abs(delta)) + (delta > 0 ? " more" : " less"))}</strong>
          {sameSpecs && <span>{t("Không có khác biệt về thông số được ghi nhận.", "The listed specifications are identical.")}</span>}
          <Link href={{ pathname: path, query }}>{t("Dừng so sánh", "Stop comparing")}</Link>
        </div>}
        <p className="browse-note">{t("Sản phẩm hư cấu. Ảnh chỉ để minh họa.", "Fictional products. Images are illustrative.")}</p>
        <div className="offer-grid">
          {offers.map((offer) => (
            <article key={offer.sku} className="dir-g-panel">
              <img src={offer.image} alt="" />
              <div>
                <h2>{second ? offer.name + " · " : ""}{offer.sku}</h2>
                <strong>{money(offer.price)}</strong>
                <dl>
                  <div><dt>{t("Cửa hàng", "Shop")}</dt><dd>{offer.shop ?? t("Chưa rõ", "Unknown")}</dd></div>
                  <div data-different={second && first.available !== second.available}><dt>{t("Có thể mua", "Available")}</dt>
                    <dd>{offer.available === null ? t("Chưa rõ số lượng", "Stock unknown")
                      : offer.available === 0 ? t("Hết hàng", "Out of stock")
                      : t("Còn " + offer.available, offer.available.toLocaleString("en-GB") + " in stock")}</dd></div>
                  {specs.map((key) => (
                    <div key={key} data-different={second && first.attributes[key] !== second.attributes[key]}>
                      <dt>{attributeLabels[key][vi ? 0 : 1]}</dt>
                      <dd>{attribute(query.lang, key, offer.attributes[key])}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="offer-actions">
                {!!offer.available && categories.slice(0, 4).includes(category) && <Link className="dir-g-button offer-studio-link"
                  aria-label={t("Phối trong Studio · ", "Use this item in Studio · ") + offer.sku}
                  href={{ pathname: "/", query: { lang: query.lang, theme: query.theme, offer: offer.sku } }}>
                  {t("Phối trong Studio", "Use in Studio")}
                </Link>}
              </div>
            </article>
          ))}
        </div>
        <div className="offer-heading offer-comparison-form">
          {choices.size > 0 && <Form action={path}>
            <input type="hidden" name="lang" value={query.lang} />
            <input type="hidden" name="theme" value={query.theme} />
            <label htmlFor="peer">{t("Chọn hoặc nhập mã cùng loại", "Choose or enter a SKU from this category")}</label>
            <input type="text" name="with" id="peer" list="peers" required maxLength={128}
              defaultValue={peer ?? choices.keys().next().value} />
            <datalist id="peers">
              {[...choices].map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </datalist>
            <Button variant="zen" type="submit" className="dir-g-button">{t("So sánh", "Compare")}</Button>
          </Form>}
        </div>
        {second && first.image === second.image && <p className="browse-note">{t("Hai mã dùng chung ảnh minh họa.", "Both offers use the same sample image.")}</p>}
        <p className="browse-note">{t(
          "MongoDB · Tra cứu tối đa hai mã và ghép dữ liệu cửa hàng, kho hàng bằng $lookup.",
          "MongoDB · Up to two SKUs joined to shop and inventory records with $lookup.",
        )}</p>
      </div>
    </Scene>
  );
}
