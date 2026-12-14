import { Button } from "../components/ui/button";
import { ShoppingCartOne } from "@/components/commercn/carts/cart-01";
import { Scene } from "./theme";
import Link from "next/link";
import { QuantityForm, type QuantityAction } from "./cart/quantity-form";
import { labels, type Line } from "../lib/model";
import { linesByShop } from "../lib/purchases";
import { totalPrice } from "../lib/match";
import { Navigation, preferences, type Preferences } from "./navigation";
import { priceFormatter } from "./catalogue/display";
import "./dir-g.css";
import "./purchase.css";

export function BuyerPage({ params, path, title, children, footer }: {
  params: Preferences; path: string; title: string; children: React.ReactNode; footer?: React.ReactNode;
}) {
  const query = preferences(params);
  return (
    <Scene className="dir-g purchases" data-cart-footer={!!footer} lang={query.lang}>
      <div className="purchase-wrap">
        <Navigation role="buyer" path={path} params={query} />
        <h1>{title}</h1>
        {children}
      </div>
      {footer}
    </Scene>
  );
}

export async function PurchaseLines({ lines, en, stock, edit, revision, held }: {
  lines: Line[]; en: boolean; stock?: Map<string, number>;
  held?: boolean; revision?: string;
  edit?: (sku: string, ...args: Parameters<QuantityAction>) => ReturnType<QuantityAction>;
}) {
  const groups = await linesByShop(lines);
  const money = priceFormatter(en);
  return <div className="purchase-groups">
    {groups.map(({ name, items }) => (
      <section className="dir-g-panel" key={items[0].seller}>
        <div className="purchase-row">
          <h2>{en ? "Shop" : "Cửa hàng"}{name && " · " + name}</h2>
          {items.length > 1 && <strong>{money(totalPrice(items))}</strong>}
        </div>
        {items.map((line, index) => (
          <ShoppingCartOne key={edit ? line.sku : index} single={items.length === 1}
            cartItem={{ name: line.name, category: labels[line.category][en ? 1 : 0], image: line.image,
              sku: line.sku, quantity: line.qty, price: money(line.price), total: money(line.price * line.qty) }}>
          {stock && <div className="purchase-stock">
            <div className="purchase-stock-counts">
              {held && <small>{en ? "Held for you" : "Đã giữ cho bạn"} · {line.qty.toLocaleString(en ? "en-GB" : "vi-VN")}</small>}
              <small>{stock.has(line.sku)
                ? (edit ? (en ? "Available to buy" : "Có thể mua") : (en ? "Available outside this order" : "Còn bán ngoài đơn")) +
                  " · " + stock.get(line.sku)!.toLocaleString(en ? "en-GB" : "vi-VN")
                : (en ? "Available stock unknown" : "Chưa rõ số lượng có thể mua")}</small>
            </div>
            {edit && (stock.get(line.sku) ?? 0) < line.qty && <strong>
              {stock.get(line.sku) ? (en ? "Not enough stock" : "Không đủ hàng") : (en ? "Unavailable" : "Không còn hàng")}
            </strong>}
            {edit && revision && <QuantityForm action={edit.bind(null, line.sku)} sku={line.sku}
              revision={revision} en={en} quantity={line.qty} available={stock.get(line.sku) ?? 0} />}
          </div>}
          </ShoppingCartOne>
        ))}
      </section>
    ))}
  </div>;
}

export function StudioLink({ params }: { params: Preferences }) {
  return <Link className="purchase-link" href={{ pathname: "/", query: preferences(params) }}>
    {params.lang === "en" ? "Back to Studio" : "Về Studio"}
  </Link>;
}
