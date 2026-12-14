import { Badge } from "@/components/ui/badge";
import { preferences } from "../navigation";
import { Scene } from "../theme";
import { pageTitle } from "../page-title";
import { connection } from "next/server";
import { ProductCardOne } from "@/components/commercn/product-cards/product-card-01";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { qaEnabled } from "../../lib/assistant/qa-contract";
import { current } from "../../lib/auth";
import { shopCards, validCategory } from "../../lib/catalogue";
import { categories, features, labels } from "../../lib/model";
import CategoryTabs from "./category-tabs";
import CatalogueQuestion from "./question";
import { nativeQuestion } from "./native-question";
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
  const query: Filters = { ...preferences({ lang, theme }), category };
  const feature = features[category];
  const names = Map.groupBy(products, ({ name }) => name);
  const cards = products.map(product => {
    const finish = attribute(query.lang, "finish", product.attributes.finish);
    const specification = attribute(query.lang, feature, product.attributes[feature]);
    const siblings = names.get(product.name)!;
    const sameFinish = siblings.filter(other => attribute(query.lang, "finish", other.attributes.finish) === finish);
    const title = [product.name];
    if (siblings.length > 1) title.push(finish);
    if (sameFinish.length > 1) title.push(specification);
    if (sameFinish.filter(other => attribute(query.lang, feature, other.attributes[feature]) === specification).length > 1) {
      title.push(product.offer.sku);
    }
    return { ...product, finish, specification, title: title.join(" · ") };
  });
  return (
    <Scene className="dir-g" lang={query.lang} data-view="catalogue">
      <CatalogueHeader query={query} role={account?.role} />
      <div className="dir-g-shell">
        <div className="dir-g-page-title" data-browsing={account?.role !== "buyer"}>
          <h1>{t("Khám phá sản phẩm", "Browse products")}</h1>
          <p>{t("Tra cứu giá, mã sản phẩm và thông số trong danh mục của zen.", "Look up prices, SKUs and specifications in the zen catalogue.")}</p>
        </div>
        <section className="browse" data-browsing={account?.role !== "buyer"} id="browse" aria-labelledby="browse-title">
          <div className="browse-heading">
            <h2 id="browse-title">{t("Sản phẩm trong danh mục", "Catalogue products")}</h2>
            <span>{t("Còn hàng trước · Giá tăng dần trong từng nhóm", "In stock first · Lowest price within each group")}</span>
          </div>
          <CategoryTabs label={t("Loại sản phẩm", "Product categories")}>
            {categories.map((item) => (
              <Button key={item} variant="zen" nativeButton={false} render={
                <a role="link" aria-current={item === category ? "page" : undefined}
                  href={"/catalogue?" + new URLSearchParams({ ...query, category: item }) + "#browse"} />
              }>
                {labels[item][vi ? 0 : 1]}
              </Button>
            ))}
          </CategoryTabs>
          {account?.role === "buyer" && <Button variant="zen" nativeButton={false} render={<a role="link" className="dir-g-button browse-question-link" href="#catalogue-question" />}>
            {t("Hỏi về loại sản phẩm này", "Ask about this category")}
          </Button>}
          {!products.length && <p>{t("Chưa có sản phẩm. Hãy chọn loại khác.", "No products yet. Try a different category.")}</p>}
          <div className="browse-grid">
            {cards.map((product) => {
              const { offer } = product;
              return (
                <ProductCardOne key={offer.sku}
                  href={{ pathname: "/products/" + encodeURIComponent(offer.sku), query }}
                  productData={{
                    name: product.title, image: product.images[0], sku: offer.sku,
                    shop: t("Cửa hàng", "Shop") + " · " + (product.shop ?? t("Chưa rõ", "Unknown")),
                    description: product.finish + " · " + product.specification,
                    price: (product.fromPrice ? t("Từ ", "From ") : "") + money(offer.price),
                  }}
                  stock={product.availability === "out-of-stock"
                    ? <Badge variant="inline" className="browse-stock">{t("Hết hàng", "Out of stock")}</Badge>
                    : product.availability === "unknown"
                      ? <Badge variant="inline" className="browse-stock" data-unknown>{t("Chưa rõ tồn kho", "Stock unknown")}</Badge>
                      : null}
                />
              );
            })}
          </div>
          <p className="browse-note">{t("Sản phẩm hư cấu. Ảnh chỉ để minh họa.", "Fictional products. Images are illustrative.")}</p>
          <p className="browse-note">{t(
            "MongoDB · Tối đa 12 sản phẩm theo chỉ mục loại và giá. Xem từng mã để kiểm tra số lượng còn lại.",
            "MongoDB · Up to 12 products using the category and price index. Open a SKU to check current stock.",
          )}</p>
        </section>
        {account?.role === "buyer" && <section className="browse-ask" id="catalogue-question" tabIndex={-1} aria-labelledby="browse-ask-title">
          <h2 id="browse-ask-title">{t("Hỏi về sản phẩm", "Ask about products")}</h2>
          <CatalogueQuestion action={nativeQuestion.bind(null, query.lang)} theme={query.theme} key={category} category={category} locale={query.lang} />
        </section>}
        {account?.role !== "buyer" && <section className="browse-ask browse-ask-guest dir-g-panel" aria-labelledby="browse-ask-title">
          <h2 id="browse-ask-title">{t("Hỏi về sản phẩm", "Ask about products")}</h2>
          <div className="browse-signin">
            <p>{t("Bạn có thể xem danh mục ngay. Để đặt câu hỏi, hãy đăng nhập bằng tài khoản người mua.",
              "Browse freely. Sign in as a buyer to ask a question.")}</p>
            <CatalogueSignIn {...query} />
          </div>
        </section>}
      </div>
    </Scene>
  );
}
