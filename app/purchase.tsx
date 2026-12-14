import { Button } from "../components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Scene } from "./theme";
import Link from "next/link";
import Image from "next/image";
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

export async function PurchaseLines({ lines, en, stock, edit, held }: {
  lines: Line[]; en: boolean; stock?: Map<string, number>;
  held?: boolean;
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
          <div className="purchase-item" key={edit ? line.sku : index}>
          <Separator aria-hidden="true" className={items.length === 1 ? "my-2" : "my-[15px]"} />
          <div className="purchase-line">
            <Image src={line.image} alt="" width={68} height={68} sizes="(max-width: 820px) 48px, 68px" />
            <div><b>{line.name}</b><small>{labels[line.category][en ? 1 : 0]} · {line.sku}</small>
              <small>{line.qty} × {money(line.price)}</small></div>
            <b>{money(line.price * line.qty)}</b>
          </div>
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
            {edit && <QuantityForm action={edit.bind(null, line.sku)}>
              <input type="number" inputMode="numeric" name="qty" min={1} max={stock.get(line.sku) ?? 0}
                key={line.qty} required defaultValue={line.qty} aria-label={(en ? "Quantity" : "Số lượng") + " · " + line.sku} />
              <Button variant="zen" type="submit" className="purchase-edit" name="action" value="update">{en ? "Update" : "Cập nhật"}</Button>
              <Button variant="zen" type="submit" className="purchase-edit" name="action" value="remove" formNoValidate>{en ? "Remove" : "Bỏ món"}</Button>
            </QuantityForm>}
          </div>}
          </div>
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
