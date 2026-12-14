import { pageTitle } from "../../page-title";
import { stateNames } from "../../order-states";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";
import { sellers } from "../../../lib/db";
import { totalPrice } from "../../../lib/match";
import { labels } from "../../../lib/model";
import { parseOrderCursor, sellerOrderPage, sellerReceipt } from "../../../lib/seller-orders";
import { Shop, shopContext, type Params } from "../shop";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Đơn của cửa hàng", "Shop orders");
}

export default async function Orders({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const context = await shopContext(params);
  const { id, lang, t, money, query } = context;
  const pathname = "/seller/orders";
  if ((params.receipt !== undefined && typeof params.receipt !== "string") ||
      (params.after !== undefined && (typeof params.after !== "string" || !parseOrderCursor(params.after)))) notFound();
  const receipt = params.receipt?.trim().replace(/^#/, "");
  if (receipt && receipt.length > 128) notFound();
  const [seller, result] = await Promise.all([
    sellers.findOne({ _id: id }),
    receipt ? sellerReceipt(id, receipt).toArray().then(rows => ({ rows, next: undefined }))
      : sellerOrderPage(id, params.after),
  ]);
  const date = new Intl.DateTimeFormat(lang === "vi" ? "vi-VN" : "en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: lang === "en" ? "medium" : "short", timeStyle: "short",
  });
  return (
    <Shop context={context} name={seller?.name} section="orders" params={params}>
      <p className="shop-note">{t(
        "Đơn gần đây · Trạng thái áp dụng cho cả đơn. Số tiền chỉ tính các món của cửa hàng bạn.",
        "Status applies to the whole order. Subtotals include only your shop’s items.",
      )}</p>
      <div className="shop-bar">
        <form className="shop-search" role="search" action={pathname}>
          <input name="lang" type="hidden" value={lang} />
          <input name="theme" type="hidden" value={query.theme} />
          <input name="receipt" maxLength={128} defaultValue={receipt}
            aria-describedby="seller-receipt-note" aria-label={t("Mã đơn đầy đủ", "Full receipt ID")} placeholder={t("Nhập mã đơn đầy đủ", "Enter full receipt ID")} />
          <button className="shop-action"><Search />{t("Tìm đơn", "Find order")}</button>
        </form>
      </div>
      <p className="shop-note" id="seller-receipt-note">{t(
        "Nhờ người mua chọn Sao chép mã đơn trên trang đơn hàng để gửi mã đầy đủ.",
        "Ask the buyer to choose Copy receipt ID on their order page to share the full ID.",
      )}</p>
      <div className="shop-list">
        {!result.rows.length && <p className="shop-row">{receipt
          ? t("Không tìm thấy đơn của cửa hàng.", "No matching order for your shop.")
          : t("Không còn đơn hàng.", "No more orders.")}</p>}
        {result.rows.map((sale, i) => (
          <details key={sale._id} open={i === 0}>
            <summary>
              <img src={sale.lines[0].image} alt="" />
              <span><strong>#{sale._id.slice(0, 8)}</strong><small>{date.format(sale.created)} (UTC+7)</small>{sale.stripeTest && <small>{t("Stripe thử nghiệm", "Stripe test")}</small>}</span>
              <span className="zen-order-status" data-state={sale.state}>{stateNames[sale.state][lang === "en" ? 1 : 0]}</span>
              <strong><small>{t("Tạm tính", "Shop subtotal")}</small>{money(totalPrice(sale.lines))}</strong>
              <ChevronDown />
            </summary>
            {sale.lines.map((line, index) => (
              <div className="shop-row" key={index}>
                <span><strong>{line.name}</strong><small>{labels[line.category][lang === "vi" ? 0 : 1]} · {line.sku}</small></span>
                <span>{line.qty} × {money(line.price)}</span>
                <strong>{money(line.qty * line.price)}</strong>
              </div>
            ))}
          </details>
        ))}
      </div>
      {(receipt || params.after || result.next) && <nav className="shop-pages" aria-label={t("Trang đơn hàng", "Order pages")}>
        {(receipt || params.after) && <Link className="shop-link" href={{ pathname, query }}>
          {t("Đơn mới nhất", "Latest orders")}
        </Link>}
        {result.next && <Link className="shop-link" href={{ pathname, query: { ...query, after: result.next } }}>
          {t("Đơn cũ hơn", "Older orders")}
        </Link>}
      </nav>}
      <p className="shop-note">{t(
        "MongoDB · Chỉ mục đa khóa theo cửa hàng và ngày đặt. Chỉ các món của cửa hàng bạn được trả về.",
        "MongoDB · Multikey index on seller and order date. Only items from your shop are shown.",
      )}</p>
    </Shop>
  );
}
