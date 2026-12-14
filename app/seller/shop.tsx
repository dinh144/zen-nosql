import { Scene } from "../theme";
import { RoleShell } from "./role-shell";
import { preferences, requireRole } from "../navigation";
import { priceFormatter } from "../catalogue/display";
import "../dir-g.css";
import "./shop.css";

export type Params = { lang?: string; theme?: string; sku?: string; page?: string; receipt?: string; after?: string };

export async function shopContext(params: Params) {
  const account = await requireRole("seller", params);
  const lang: "en" | "vi" = params.lang === "en" ? "en" : "vi";
  const { theme } = preferences(params);
  const t = (vi: string, en: string) => lang === "vi" ? vi : en;
  return { id: account._id, t, money: priceFormatter(lang === "en"), lang, theme, query: { lang, theme } };
}

export function Shop({ context, name, section, params, children }: {
  context: Awaited<ReturnType<typeof shopContext>>;
  name?: string;
  section: "inventory" | "orders";
  params: Params;
  children: React.ReactNode;
}) {
  const { t, lang, query } = context;
  const pathname = "/seller/" + section;
  const stock = section === "inventory";
  const title = t("Kho hàng", "Inventory");
  const orders = t("Đơn hàng", "Orders");
  return (
    <Scene className="dir-g shop" lang={lang}>
      <RoleShell role="seller" path={pathname} query={query}
        filters={stock
          ? { ...(params.sku ? { sku: params.sku } : {}), ...(params.page ? { page: params.page } : {}) }
          : { ...(params.receipt ? { receipt: params.receipt } : {}), ...(params.after ? { after: params.after } : {}) }}>
      <div className="shop-wrap">
        <div className="shop-heading">
          <p>{name ?? t("Cửa hàng của bạn", "Your shop")}</p>
          <h1>{stock ? title : orders}</h1>
        </div>
        {children}
      </div>
      </RoleShell>
    </Scene>
  );
}
