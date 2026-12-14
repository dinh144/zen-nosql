import { Scene } from "./theme";
import Link from "next/link";
import { Navigation, preferences, type Preferences } from "./navigation";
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

export function StudioLink({ params }: { params: Preferences }) {
  return <Link className="purchase-link" href={{ pathname: "/", query: preferences(params) }}>
    {params.lang === "en" ? "Back to Studio" : "Về Studio"}
  </Link>;
}
