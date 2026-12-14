import { notFound } from "next/navigation";
import { receiptFor } from "../../../lib/purchases";
import { money } from "../../catalogue/display";
import { preferences, requireRole, type Preferences } from "../../navigation";
import { BuyerPage, PurchaseLines, StudioLink } from "../../purchase";
import { stateNames } from "../../order-states";

export default async function Receipt({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Preferences>;
}) {
  const query = preferences(await searchParams);
  const buyer = await requireRole("buyer", query);
  const { id } = await params;
  const order = await receiptFor(buyer._id, id);
  if (!order) notFound();
  const en = query.lang === "en";
  const t = (vi: string, english: string) => en ? english : vi;
  return (
    <BuyerPage params={query} path={"/orders/" + id} title={t("Đơn hàng", "Order") + " #" + id.slice(0, 8)}>
      <div className="purchase-grid">
        <PurchaseLines lines={order.lines} en={en} />
        <section className="purchase-total dir-g-panel">
          <h2 role="status">{order.state === "paid" ? t("Đã thanh toán đơn hàng", "Order paid") : stateNames[order.state][en ? 1 : 0]}</h2>
          <strong>{money(order.total)}</strong>
          <StudioLink params={query} />
        </section>
      </div>
    </BuyerPage>
  );
}
