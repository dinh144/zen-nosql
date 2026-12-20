import { ValidatedForm } from "../validated-form";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { sellerReceiptInput } from "../../../lib/forms/queries";
import { pageTitle } from "../../page-title";
import { stateNames } from "../../order-states";
import OrderFeedPanel from "../../order-feed-panel";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";
import { sellers } from "../../../lib/db";
import { totalPrice } from "../../../lib/match";
import { labels } from "../../../lib/model";
import { sellerOrderPage, sellerReceipt } from "../../../lib/seller-orders";
import { Shop, shopContext, type Params } from "../shop";
import "./orders.css";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Đơn của cửa hàng", "Shop orders");
}

export default async function Orders({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const context = await shopContext(params);
  const { id, lang, t, money, query } = context;
  const pathname = "/seller/orders";
  const parsed = sellerReceiptInput(lang === "en" ? "en" : "vi").safeParse(params);
  if (!parsed.success) notFound();
  const { receipt } = parsed.data;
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
      <div className="orders-feed"><OrderFeedPanel en={lang === "en"} /></div>
      <div className="shop-bar orders-bar">
        <p className="shop-note">{t(
          "Trạng thái áp dụng cho cả đơn. Tạm tính chỉ gồm các món của cửa hàng bạn.",
          "Status applies to the whole order. Subtotals include only your shop’s items.",
        )}</p>
        <ValidatedForm kind="receipt" lang={lang} className="shop-search" role="search" action={pathname}>
          <input name="lang" type="hidden" value={lang} />
          <input name="theme" type="hidden" value={query.theme} />
          <Input name="receipt" maxLength={128} defaultValue={receipt}
            aria-describedby="seller-receipt-note" aria-label={t("Mã đơn đầy đủ", "Full receipt ID")} placeholder={t("Nhập mã đơn đầy đủ", "Enter full receipt ID")} />
          <Button type="submit" className="shop-action"><Search />{t("Tìm đơn", "Find order")}</Button>
        </ValidatedForm>
      </div>
      <p className="shop-note" id="seller-receipt-note">{t(
        "Nhờ người mua chọn Sao chép mã đơn trên trang đơn hàng để gửi mã đầy đủ.",
        "Ask the buyer to choose Copy receipt ID on their order page to share the full ID.",
      )}</p>
      <h2 className="sr-only">{t("Danh sách đơn", "Order list")}</h2>
      <div className="shop-list orders-list">
        {!result.rows.length && <p className="shop-row">{receipt
          ? t("Không tìm thấy đơn của cửa hàng.", "No matching order for your shop.")
          : t("Không còn đơn hàng.", "No more orders.")}</p>}
        {result.rows.map((sale, index) => (
          <details data-slot="accordion-item" key={sale._id} open={index === 0}>
            <summary className="shop-trigger">
              <img src={sale.lines[0].image} alt="" />
              <span><strong>#{sale._id.slice(0, 8)}</strong><small>{date.format(sale.created)} (UTC+7)</small>{sale.stripeTest && <Badge variant="outline">{t("Stripe thử nghiệm", "Stripe test")}</Badge>}</span>
              <Badge variant="outline" className="zen-order-status" data-state={sale.state}>{stateNames[sale.state][lang === "en" ? 1 : 0]}</Badge>
              <strong><small>{t("Tạm tính", "Shop subtotal")}</small>{money(totalPrice(sale.lines))}</strong>
              <ChevronDown className="shop-disclosure-icon" aria-hidden="true" />
            </summary>
            <div className="shop-details">
              <Table className="shop-order-lines" aria-label={t("Món trong đơn", "Order items")}>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("Món", "Item")}</TableHead>
                    <TableHead>{t("Số lượng × Giá", "Quantity × Price")}</TableHead>
                    <TableHead>{t("Tạm tính", "Subtotal")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sale.lines.map((line, index) => (
                    <TableRow key={index}>
                      <TableCell><strong>{line.name}</strong><small>{labels[line.category][lang === "vi" ? 0 : 1]} · {line.sku}</small></TableCell>
                      <TableCell>{line.qty.toLocaleString(lang === "en" ? "en-GB" : "vi-VN")} × {money(line.price)}</TableCell>
                      <TableCell><strong>{money(line.qty * line.price)}</strong></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </details>
        ))}
      </div>
      {(receipt || params.after || result.next) && <Pagination className="shop-pages" aria-label={t("Trang đơn hàng", "Order pages")}>
        {(receipt || params.after) && <Link className="shop-link" href={{ pathname, query }}>
          {t("Đơn mới nhất", "Latest orders")}
        </Link>}
        {result.next && <Link className="shop-link" href={{ pathname, query: { ...query, after: result.next } }}>
          {t("Đơn cũ hơn", "Older orders")}
        </Link>}
      </Pagination>}
      <p className="shop-note">{t(
        "MongoDB · Chỉ mục đa khóa theo cửa hàng và ngày đặt. Chỉ các món của cửa hàng bạn được trả về.",
        "MongoDB · Multikey index on seller and order date. Only items from your shop are shown.",
      )}</p>
    </Shop>
  );
}
