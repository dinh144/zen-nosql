import Link from "next/link";
import { labels, type Line } from "../lib/model";
import { linesByShop } from "../lib/purchases";
import { totalPrice } from "../lib/match";
import { Navigation, preferences, type Preferences } from "./navigation";
import { money } from "./catalogue/display";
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

export async function PurchaseLines({ lines, en }: { lines: Line[]; en: boolean }) {
  const groups = await linesByShop(lines);
  return <div className="purchase-groups">
    {groups.map(({ name, items }) => (
      <section className="dir-g-panel" key={items[0].seller}>
        <div className="purchase-row">
          <h2>{en ? "Shop" : "Cửa hàng"}{name && " · " + name}</h2>
          <strong>{money(totalPrice(items))}</strong>
        </div>
        {items.map((line, index) => (
          <div className="purchase-line" key={index}>
            <img src={line.image} alt="" />
            <div><b>{line.name}</b><small>{labels[line.category][en ? 1 : 0]} · {line.sku}</small>
              <small>{line.qty} × {money(line.price)}</small></div>
            <b>{money(line.price * line.qty)}</b>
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
