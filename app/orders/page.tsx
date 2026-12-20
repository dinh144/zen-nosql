import { OrderOne } from "@/components/commercn/orders/order-01";
import "./history.css";
import { Empty } from "@/components/ui/empty";
import { pageTitle } from "../page-title";
import { recentOrders } from "../../lib/purchases";
import { BuyerPage, StudioLink } from "../purchase";
import { requireRole, preferences, type Preferences } from "../navigation";
import { formatCount, priceFormatter } from "../catalogue/display";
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
      <div className={rows.length ? "order-history" : "dir-g-panel"}>
        {rows.length ? rows.map((order) => (
          <OrderOne key={order._id} href={{ pathname: "/orders/" + order._id, query }}
            orderData={{
              image: order.image, orderNumber: order._id.slice(0, 8), orderDate: localTime(order.created, en),
              state: order.state, status: stateNames[order.state][en ? 1 : 0], total: money(order.total),
              quantity: formatCount(order.quantity, en) + " " + t("món", order.quantity === 1 ? "item" : "items"),
            }} />
        )) : <Empty className="purchase-total items-start border-0 p-0 text-left justify-start">
          <h2>{t("Bạn chưa có đơn hàng.", "No orders yet.")}</h2>
          <p>{t("Phối bộ sản phẩm trong Studio để bắt đầu.", "Build a set in Studio to get started.")}</p>
          <StudioLink params={query} />
        </Empty>}
      </div>
      <p className="purchase-note">{t("MongoDB · Chỉ mục người mua và ngày đặt giúp tìm 10 đơn mới nhất của bạn.",
        "MongoDB · An index on buyer and order date finds your ten most recent orders.")}</p>
    </BuyerPage>
  );
}
