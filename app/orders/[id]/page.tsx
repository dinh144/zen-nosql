import { Alert } from "@/components/ui/alert";
import "./receipt.css";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { Button } from "../../../components/ui/button";
import CopyReceipt from "../copy-receipt";
import { pageTitle } from "../../page-title";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { availability, receiptFor } from "../../../lib/purchases";
import { checkoutMode, holdDuration } from "../../../lib/hold-duration";
import { stripeReady } from "../../../lib/stripe";
import { release, confirm } from "../../actions";
import { priceFormatter } from "../../catalogue/display";
import { preferences, requireRole, type Preferences } from "../../navigation";
import { PurchaseLines } from "../../purchase-lines";
import { BuyerPage } from "../../purchase";
import { holdNotice, localTime, orderPaid, stateNames, stripeNotice, stripeWait, stripeReopen } from "../../order-states";

export async function generateMetadata({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return pageTitle(query, "Đơn hàng #" + id.slice(0, 8), "Order #" + id.slice(0, 8));
}

export default async function Receipt({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Preferences & { retry?: string }>;
}) {
  const options = await searchParams;
  const query = preferences(options);
  const buyer = await requireRole("buyer", options);
  const { id } = await params;
  const order = await receiptFor(buyer._id, id);
  if (!order) notFound();
  const en = query.lang === "en";
  const money = priceFormatter(en);
  const t = (vi: string, english: string) => en ? english : vi;
  const deadline = new Date(order.created.getTime() + holdDuration);
  const held = order.state === "held";
  const mode = checkoutMode(order.created, order.hasSession);
  const pending = held && deadline.getTime() <= Date.now();
  const path = "/orders/" + id;
  const self = path + "?" + new URLSearchParams(query);
  const stock = await availability(order.lines);

  async function pay() {
    "use server";
    const result = await confirm(id, query);
    if (result?.url) redirect(result.url);
    redirect(result?.order.state === "paid" ? self : self + "&retry=1");
  }

  async function cancel() {
    "use server";
    const released = await release(id);
    redirect(released && released.state !== "held" ? self : self + "&retry=1");
  }

  return (
    <BuyerPage params={query} path={path} title={held && !pending ? stateNames.held[en ? 1 : 0] : t("Đơn hàng", "Order")}>
      {options.retry && <Alert className="purchase-alert">{t(
        "Chưa thể hoàn tất. Hãy kiểm tra lại trạng thái đơn hàng trước khi thử lại.", "Couldn’t complete the request. Check the current order status before trying again.")}</Alert>}
      <div className="purchase-grid purchase-receipt-grid">
        <PurchaseLines lines={order.lines} en={en} stock={stock} held={held && !pending} />
        <section className="purchase-total dir-g-panel">
          {held && !pending ? <div role="status"><h2>{t("Giữ đến", "Held until")} · {localTime(deadline, en)}</h2>
            <p>{holdNotice[en ? 1 : 0]}</p></div> :
            <div role="status"><h2>{order.state === "paid" ? orderPaid[en ? 1 : 0] : stateNames[order.state][en ? 1 : 0]}</h2></div>}
          <div className="purchase-receipt-reference">
            <p>{t("Mã đơn", "Order number")} · #{id.slice(0, 8)}</p>
            <CopyReceipt id={id} en={en} />
          </div>
          <Collapsible>
            <CollapsibleTrigger type="button">{t("Mã đơn đầy đủ", "Full receipt ID")}</CollapsibleTrigger>
            <CollapsibleContent><p>{id}</p></CollapsibleContent>
          </Collapsible>
          <noscript><p>{id}</p></noscript>
          <p>{t("Đặt lúc", "Placed")} · {localTime(order.created, en)}</p>
          <div className="receipt-amount">
            <span>{t("Tổng cộng", "Total")}</span>
            <strong>{money(order.total)}</strong>
          </div>

          {pending && <p>{t("Đã đến hạn giữ hàng. Hệ thống đang kiểm tra trạng thái đơn hàng.", "The reservation deadline has passed. We’re checking your order status.")}</p>}
          {held && !pending && stripeReady && <p>{(mode === "wait" ? stripeWait : stripeNotice)[en ? 1 : 0]}</p>}
          {held && !pending && !stripeReady && <p>{t(
            "Đơn này chưa hỗ trợ thanh toán trực tuyến.",
            "Online payment is unavailable for this order.")}</p>}
          {held && !pending && stripeReady && mode !== "wait" && <form action={pay}>
            <Button variant="zen" type="submit" className="dir-g-button">{mode === "reopen" ? stripeReopen[en ? 1 : 0] : t("Thanh toán thử", "Test checkout")}</Button>
          </form>}
          {held && !pending && (stripeReady || (!order.stripeStarted && !order.hasSession)) && <form action={cancel}>
            <Button variant="zen" type="submit" className="purchase-cancel">{t("Hủy giữ hàng", "Cancel reservation")}</Button>
          </form>}
          <a className="purchase-link receipt-recheck" href={self}>{t("Kiểm tra lại tình trạng hàng", "Recheck stock")}</a>
          <Link className="purchase-link" href={{ pathname: "/orders", query }}>{t("Về danh sách đơn hàng", "Back to orders")}</Link>
        </section>
      </div>
    </BuyerPage>
  );
}
