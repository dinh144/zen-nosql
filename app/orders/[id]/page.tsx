import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { availability, receiptFor } from "../../../lib/purchases";
import { holdDuration } from "../../../lib/hold-duration";
import { stripeReady } from "../../../lib/stripe";
import { release, confirm } from "../../actions";
import { money } from "../../catalogue/display";
import { preferences, requireRole, type Preferences } from "../../navigation";
import { BuyerPage, PurchaseLines } from "../../purchase";
import { localTime, stateNames } from "../../order-states";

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
  const t = (vi: string, english: string) => en ? english : vi;
  const deadline = new Date(order.created.getTime() + holdDuration);
  const held = order.state === "held";
  const pending = held && deadline.getTime() <= Date.now();
  const path = "/orders/" + id;
  const self = path + "?" + new URLSearchParams(query);
  const stock = await availability(order.lines);

  async function act() {
    "use server";
    if (stripeReady) {
      const result = await confirm(id, query);
      if (result?.url) redirect(result.url);
      redirect(result?.order.state === "paid" ? self : self + "&retry=1");
    }
    const released = await release(id);
    redirect(released && released.state !== "held" ? self : self + "&retry=1");
  }

  return (
    <BuyerPage params={query} path={path} title={t("Đơn hàng", "Order") + " #" + id.slice(0, 8)}>
      {options.retry && <p className="purchase-alert" role="alert">{t(
        "Chưa thể hoàn tất. Hãy kiểm tra lại trạng thái đơn hàng.", "Couldn’t complete the request. Check the current order status.")}</p>}
      <div className="purchase-grid">
        <PurchaseLines lines={order.lines} en={en} stock={stock} />
        <section className="purchase-total dir-g-panel">
          <div role="status"><h2>{order.state === "paid" ? t("Đã thanh toán đơn hàng", "Order paid") : stateNames[order.state][en ? 1 : 0]}</h2></div>
          <p>{t("Đặt lúc", "Placed")} · {localTime(order.created, en)}</p>
          <strong>{money(order.total)}</strong>
          {held && <p>{t("Giữ đến", "Held until")} · {localTime(deadline, en)}</p>}
          {pending && <p>{t("Đang kiểm tra trạng thái sau thời hạn giữ hàng.", "Awaiting confirmation after the hold deadline.")}</p>}
          {held && !pending && !stripeReady && <p>{t(
            "Thanh toán thử chưa được bật. Khi cửa hàng bật Stripe, bạn có thể thanh toán tại đây trước khi hết hạn giữ hàng.",
            "Test checkout is off. If Stripe is enabled before the hold expires, you can pay here.")}</p>}
          {held && !pending && (stripeReady || !order.stripeStarted) && <form action={act}>
            <button className="dir-g-button">{stripeReady ? t("Thanh toán thử", "Test checkout") : t("Hủy giữ hàng", "Cancel reservation")}</button>
          </form>}
          <a className="purchase-link" href={self}>{t("Kiểm tra lại tình trạng hàng", "Recheck stock")}</a>
          <Link className="purchase-link" href={{ pathname: "/orders", query }}>{t("Về danh sách đơn hàng", "Back to orders")}</Link>
        </section>
      </div>
      <p className="purchase-note">{t(
        "MongoDB · Giá được lưu trong đơn hàng. Số lượng hiện còn lấy từ kho và không bao gồm hàng đang giữ.",
        "MongoDB · Order prices are frozen. Current stock excludes reserved quantities.")}</p>
    </BuyerPage>
  );
}
