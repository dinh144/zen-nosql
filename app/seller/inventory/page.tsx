import { ValidatedForm } from "../validated-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { sellerInventoryInput, sellerSkuInput } from "../../../lib/forms/queries";
import { pageTitle } from "../../page-title";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { sellerInventory } from "../../../lib/reports";
import { categories, labels } from "../../../lib/model";
import { Shop, shopContext, type Params } from "../shop";
import { portraitStyles } from "../../../lib/portraits";
import { attribute } from "../../catalogue/display";
import { Edit } from "./edit";
import { AddProduct, ManageProduct } from "./product-forms";
import "./inventory.css";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Kho hàng", "Inventory");
}

export default async function Inventory({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const context = await shopContext(params);
  const { t, id, query, lang, money } = context;
  const parsed = sellerInventoryInput(lang === "en" ? "en" : "vi").safeParse(params);
  if (!parsed.success) notFound();
  const { sku, page } = parsed.data;
  const invalid = sku !== undefined && !sellerSkuInput(lang === "en" ? "en" : "vi").safeParse(sku).success;
  const data = invalid ? null : await sellerInventory(id, page, sku);
  const pathname = "/seller/inventory";
  return (
    <Shop context={context} name={data?.name} section="inventory" params={params}>
      <div className="shop-bar stock-bar">
        <div>
          {data && <strong>{data.count.toLocaleString(lang === "en" ? "en-GB" : "vi-VN")} {t("sản phẩm", data.count === 1 ? "product" : "products")}</strong>}
          <p className="shop-stock-guide">{t("Số lượng có thể bán không tính hàng đang giữ cho khách.",
            "Available stock excludes items reserved for customers.")}</p>
        </div>
        <ValidatedForm kind="inventory" lang={lang} className="shop-search" role="search" action={pathname}>
          <input name="lang" type="hidden" value={lang} />
          <input name="theme" type="hidden" value={query.theme} />
          <Input name="sku" maxLength={128} defaultValue={sku} aria-label={t("Mã sản phẩm", "SKU")} placeholder={t("Nhập mã sản phẩm", "Enter SKU")} />
          <Button type="submit" className="shop-action"><Search />{t("Tìm mã", "Find SKU")}</Button>
        </ValidatedForm>
      </div>
      <AddProduct query={query} groups={categories.map((category) => ({
        label: labels[category][lang === "vi" ? 0 : 1],
        styles: portraitStyles.filter((style) => style.category === category).map(({ image, attributes }) => ({
          image, label: Object.entries(attributes).map(([key, value]) => attribute(lang, key, value)).join(" · "),
        })),
      }))} />
      <h2 className="sr-only">{t("Danh sách sản phẩm", "Product list")}</h2>
      <div className="shop-list stock-list">
        {!data?.rows.length && <section className="shop-row">
          <h2>{invalid ? t("Mã sản phẩm không hợp lệ.", "Invalid SKU.") : t("Không tìm thấy sản phẩm.", "No products found.")}</h2>
          {sku && <Link className="shop-link" href={{ pathname, query }}>{t("Xóa bộ lọc", "Clear filter")}</Link>}
          {!sku && page > 0 && <Link className="shop-link" href={{ pathname, query }}>{t("Xem tất cả sản phẩm", "All products")}</Link>}
        </section>}
        {data?.rows.map((product, index) => (
          <details data-slot="accordion-item" key={product._id} open={index === 0}>
            <summary className="shop-trigger">
              <img src={product.images[0]} alt="" />
              <span><strong>{product.name}</strong><small>{labels[product.category][lang === "vi" ? 0 : 1]} · {product.variants.map((v) => v.sku).join(", ")}</small></span>
              <span>{product.variants.some((v) => !v.stock) ? t("Chưa rõ số lượng", "Stock unknown")
                : t("Có thể bán", "Available") + " · " + product.available.toLocaleString(lang === "en" ? "en-GB" : "vi-VN")}</span>
              <strong>{product.variants.length > 1 && <small>{t("Từ", "From")}</small>}{money(Math.min(...product.variants.map((v) => v.price)))}</strong>
              <ChevronDown className="shop-disclosure-icon" aria-hidden="true" />
            </summary>
            <div className="shop-details">
            {product.variants.map(({ sku, price, stock }) => (
              <div className="shop-row" key={sku}>
                <strong>{sku}<small>{money(price)}</small></strong>
                {stock ? <>
                  <span className="stock-held">{t("Đang giữ", "Reserved")} · {stock.held.toLocaleString(lang === "en" ? "en-GB" : "vi-VN")}</span>
                  <Edit stock={stock} english={lang === "en"} />
                </> : <p>{t("Chưa có dữ liệu kho.", "Stock data unavailable.")}</p>}
              </div>
            ))}
            <ManageProduct id={product._id} name={product.name} english={lang === "en"}
              variants={product.variants.map(({ sku, price }) => ({ sku, price }))} />
            </div>
          </details>
        ))}
      </div>
      {sku && data?.rows.length ? <p className="shop-note"><Link className="shop-link" href={{ pathname, query }}>{t("Xem tất cả sản phẩm", "All products")}</Link></p>
        : !!data?.rows.length && <Pagination className="shop-pages" aria-label={t("Phân trang", "Pages")}>
          {page > 0 && <Link aria-label={t("Trang trước", "Previous page")} className="dir-g-icon" href={{ pathname, query: { ...query, page } }}><ChevronLeft /></Link>}
          <span>{page + 1} / {Math.ceil(data.count / 10)}</span>
          {(page + 1) * 10 < data.count && page < 500 && <Link aria-label={t("Trang sau", "Next page")} className="dir-g-icon" href={{ pathname, query: { ...query, page: page + 2 } }}><ChevronRight /></Link>}
        </Pagination>}
      <p className="shop-note">{t("MongoDB · Tra cứu theo chỉ mục mã sản phẩm. Chỉ cập nhật số lượng có thể bán khi số liệu kho vẫn khớp.",
        "MongoDB · Indexed SKU lookup. Stock updates only if the available and reserved quantities haven’t changed.")}</p>
    </Shop>
  );
}
