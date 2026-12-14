import { pageTitle } from "../../page-title";
import { stateNames } from "../../order-states";
import { ChevronDown } from "lucide-react";
import { sellers } from "../../../lib/db";
import { totalPrice } from "../../../lib/match";
import { labels } from "../../../lib/model";
import { sellerOrders } from "../../../lib/reports";
import { Shop, shopContext, type Params } from "../shop";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Đơn của cửa hàng", "Shop orders");
}

export default async function Orders({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const context = await shopContext(params);
  const { id, lang, t, money } = context;
  const [seller, sales] = await Promise.all([
    sellers.findOne({ _id: id }),
    sellerOrders(id).toArray(),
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
      <div className="shop-list">
        {!sales.length && <p className="shop-row">{t("Chưa có đơn hàng.", "No orders yet.")}</p>}
        {sales.map((sale, i) => (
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
      <p className="shop-note">{t(
        "MongoDB · Chỉ mục đa khóa theo cửa hàng và ngày đặt. Chỉ các món của cửa hàng bạn được trả về.",
        "MongoDB · Multikey index on seller and order date. Only items from your shop are shown.",
      )}</p>
    </Shop>
  );
}
