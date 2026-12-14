import Link from "next/link";
import Image from "next/image";
import { labels, type Line } from "../lib/model";
import { linesByShop } from "../lib/purchases";
import { totalPrice } from "../lib/match";
import { Navigation, preferences, type Preferences } from "./navigation";
import { priceFormatter } from "./catalogue/display";
import "./dir-g.css";
import "./purchase.css";

export function BuyerPage({ params, path, title, children }: {
  params: Preferences; path: string; title: string; children: React.ReactNode;
}) {
  const query = preferences(params);
  return (
    <main className="dir-g purchases" lang={query.lang} data-theme={query.theme}>
      <div className="purchase-wrap">
        <Navigation role="buyer" path={path} params={query} />
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}

export async function PurchaseLines({ lines, en, stock, edit, conflictSku, held }: {
  lines: Line[]; en: boolean; stock?: Map<string, number>;
  conflictSku?: string;
  held?: boolean;
  edit?: (sku: string, form: FormData) => Promise<void>;
}) {
  const groups = await linesByShop(lines);
  const money = priceFormatter(en);
  return <div className="purchase-groups">
    {groups.map(({ name, items }) => (
      <section className="dir-g-panel" data-single-shop-line={items.length === 1} key={items[0].seller}>
        <div className="purchase-row">
          <h2>{en ? "Shop" : "Cửa hàng"}{name && " · " + name}</h2>
          {items.length > 1 && <strong>{money(totalPrice(items))}</strong>}
        </div>
        {items.map((line, index) => (
          <div className="purchase-item" key={index}>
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
            {conflictSku === line.sku && <p className="purchase-line-feedback">
              {en ? "Couldn’t update this item. Check the available stock and quantity." : "Chưa cập nhật được món này. Kiểm tra số lượng còn bán và số lượng đã nhập."}
            </p>}
            {edit && <form action={edit.bind(null, line.sku)}>
              <input type="number" inputMode="numeric" name="qty" min={1} max={stock.get(line.sku) ?? 0}
                key={line.qty} required defaultValue={line.qty} aria-label={(en ? "Quantity" : "Số lượng") + " · " + line.sku} />
              <button className="purchase-edit" name="action" value="update">{en ? "Update" : "Cập nhật"}</button>
              <button className="purchase-edit" name="action" value="remove" formNoValidate>{en ? "Remove" : "Bỏ món"}</button>
            </form>}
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
