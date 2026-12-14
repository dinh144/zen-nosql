import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut, Moon, Sun } from "lucide-react";
import { current, logout } from "../../lib/auth";
import "../dir-g.css";
import "./shop.css";

export type Params = { lang?: string; theme?: string; sku?: string; page?: string };

export async function shopContext(params: Params) {
  const account = await current("seller");
  if (!account) redirect("/");
  const lang = params.lang === "en" ? "en" : "vi";
  const theme = params.theme === "light" ? "light" : "dark";
  const t = (vi: string, en: string) => lang === "vi" ? vi : en;
  return { id: account._id, t, lang, theme, query: { lang, theme } };
}

export const money = (value: number) => value.toLocaleString("vi-VN") + "\u00a0₫";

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
  const light = theme === "light";
  const title = t("Kho hàng", "Inventory");
  const orders = t("Đơn hàng", "Orders");
  return (
    <main className="dir-g shop" data-theme={theme} lang={lang}>
      <div className="shop-wrap">
        <header className="dir-g-header">
          <Link className="dir-g-brand" href={{ pathname: "/seller/inventory", query }}>
            <img src="/brand/mark.svg" alt="" />zen
          </Link>
          <nav aria-label={t("Cửa hàng", "Shop")}>
            <Link href={{ pathname: "/seller/inventory", query }} aria-current={stock ? "page" : undefined}>{title}</Link>
            <Link href={{ pathname: "/seller/orders", query }} aria-current={!stock ? "page" : undefined}>{orders}</Link>
          </nav>
          <div className="shop-tools">
            <Link className="dir-g-icon" href={{ pathname, query: { ...params, lang: t("en", "vi") } }}>{t("EN", "VI")}</Link>
            <Link className="dir-g-icon" aria-label={light ? t("Giao diện tối", "Dark theme") : t("Giao diện sáng", "Light theme")}
              href={{ pathname, query: { ...params, theme: light ? "dark" : "light" } }}>
              {light ? <Moon /> : <Sun />}
            </Link>
            <form action={async () => {
              "use server";
              await logout();
              redirect("/");
            }}>
              <button className="dir-g-icon" aria-label={t("Đăng xuất", "Sign out")}><LogOut /></button>
            </form>
          </div>
        </header>
        <div className="shop-heading">
          <p>{name ?? t("Cửa hàng của bạn", "Your shop")}</p>
          <h1>{stock ? title : orders}</h1>
        </div>
        {children}
      </div>
    </main>
  );
}
