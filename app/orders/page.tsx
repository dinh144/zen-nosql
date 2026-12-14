import { Badge } from "@/components/ui/badge";
import { pageTitle } from "../page-title";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { recentOrders } from "../../lib/purchases";
import { BuyerPage, StudioLink } from "../purchase";
import { requireRole, preferences, type Preferences } from "../navigation";
import { priceFormatter } from "../catalogue/display";
import { localTime, stateNames } from "../order-states";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Đơn hàng của tôi", "My orders");
}

export default async function Orders({ searchParams }: { searchParams: Promise<Preferences> }) {
  const params = await searchParams;
  const buyer = await requireRole("buyer", params);
  const query = preferences(params);
  const en = query.lang === "en";
  const money = priceFormatter(en);
  const t = (vi: string, english: string) => en ? english : vi;
  const rows = await recentOrders(buyer._id).toArray();
  return (
    <BuyerPage params={query} path="/orders" title={t("Đơn hàng gần đây", "Recent orders")}>
      <div className="dir-g-panel">
        {rows.length ? rows.map((order) => (
          <Link className="purchase-order" key={order._id} prefetch={false}
            href={{ pathname: "/orders/" + order._id, query }}>
            <img src={order.image} alt="" />
            <span><b>#{order._id.slice(0, 8)}</b><small>{localTime(order.created, en)}</small></span>
            <span><Badge variant="order" data-state={order.state}>{stateNames[order.state][en ? 1 : 0]}</Badge></span>
            <span><strong>{money(order.total)}</strong><small>{order.quantity} {t("món", order.quantity === 1 ? "item" : "items")}</small></span>
            <ChevronRight />
          </Link>
        )) : <div className="purchase-total">
          <h2>{t("Bạn chưa có đơn hàng.", "No orders yet.")}</h2>
          <p>{t("Phối bộ sản phẩm trong Studio để bắt đầu.", "Build a set in Studio to get started.")}</p>
          <StudioLink params={query} />
        </div>}
      </div>
      <p className="purchase-note">{t("MongoDB · Chỉ mục người mua và ngày đặt giúp tìm 10 đơn mới nhất của bạn.",
        "MongoDB · An index on buyer and order date finds your ten most recent orders.")}</p>
    </BuyerPage>
  );
}
