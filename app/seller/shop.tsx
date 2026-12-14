import { Navigation, requireRole } from "../navigation";
import { priceFormatter } from "../catalogue/display";
import "../dir-g.css";
import "./shop.css";

export type Params = { lang?: string; theme?: string; sku?: string; page?: string; receipt?: string; after?: string };

export async function shopContext(params: Params) {
  const account = await requireRole("seller", params);
  const lang = params.lang === "en" ? "en" : "vi";
  const theme = params.theme === "light" ? "light" : "dark";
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
  const { t, lang, theme, query } = context;
  const pathname = "/seller/" + section;
  const stock = section === "inventory";
  const title = t("Kho hàng", "Inventory");
  const orders = t("Đơn hàng", "Orders");
  return (
    <main className="dir-g shop" data-theme={theme} lang={lang}>
      <div className="shop-wrap">
        <Navigation role="seller" path={pathname} params={query}
          filters={stock
            ? { ...(params.sku ? { sku: params.sku } : {}), ...(params.page ? { page: params.page } : {}) }
            : { ...(params.receipt ? { receipt: params.receipt } : {}), ...(params.after ? { after: params.after } : {}) }} />
        <div className="shop-heading">
          <p>{name ?? t("Cửa hàng của bạn", "Your shop")}</p>
          <h1>{stock ? title : orders}</h1>
        </div>
        {children}
      </div>
    </main>
  );
}
