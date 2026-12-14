import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut, Moon, ShoppingBag, Sun } from "lucide-react";
import { current, logout } from "../lib/auth";
import { qaEnabled } from "../lib/assistant/qa-contract";
import type { Role } from "../lib/model";
import "./navigation.css";

export type Preferences = { lang?: string; theme?: string };

export function preferences(params: Preferences) {
  const lang = params.lang === "en" ? "en" : "vi";
  const theme = params.theme === "dark" ? "dark" : "light";
  return { lang, theme } as const;
}

export function roleHome(role: Role | undefined, params: Preferences) {
  const path = role === "seller" ? "/seller/inventory" : role === "admin" ? "/admin" : "/";
  return path + (params.lang || params.theme ? "?" + new URLSearchParams(preferences(params)) : "");
}

export async function requireRole(role: Role, params: Preferences) {
  const account = await current();
  if (account?.role !== role) redirect(roleHome(account?.role, params));
  return account;
}

export function Navigation({ role, path, params, filters = {} }: {
  role?: Role;
  path: string;
  params: Preferences;
  filters?: Record<string, string>;
}) {
  const query = preferences(params);
  const en = query.lang === "en";
  const dark = query.theme === "dark";
  const t = (vi: string, english: string) => en ? english : vi;
  const links: [string, string][] = [];
  if (role === "seller") {
    links.push(["/seller/inventory", t("Kho hàng", "Inventory")], ["/seller/orders", t("Đơn hàng", "Orders")]);
  } else if (role !== "admin") {
    links.push(["/", t("Về Studio", "Back to Studio")]);
    if (qaEnabled()) links.push(["/catalogue", t("Danh mục", "Catalogue")]);
    if (role === "buyer") links.push(["/scenes", t("Ảnh của tôi", "My photos")], ["/orders", t("Đơn hàng", "Orders")]);
  }
  const home = roleHome(role, query);
  return (
    <header className="zen-header">
      <Link className="dir-g-brand" href={home}><img src="/brand/mark.svg" alt="" />zen</Link>
      <nav className="zen-controls" aria-label={t("Tùy chọn", "Preferences")}>
        <Link className="dir-g-icon" scroll={false} href={{ pathname: path, query: { ...filters, ...query, lang: t("en", "vi") } }}>{t("EN", "VI")}</Link>
        <Link className="dir-g-icon" scroll={false} aria-label={dark ? t("Giao diện sáng", "Light theme") : t("Giao diện tối", "Dark theme")}
          href={{ pathname: path, query: { ...filters, ...query, theme: dark ? "light" : "dark" } }}>
          {dark ? <Sun /> : <Moon />}
        </Link>
        {role === "buyer" && <Link className="dir-g-icon" href={{ pathname: "/cart", query }}
          prefetch={false} aria-label={t("Giỏ hàng", "Cart")} aria-current={path === "/cart" ? "page" : undefined}>
          <ShoppingBag />
        </Link>}
        {role && <form action={async () => {
          "use server";
          await logout();
          redirect(roleHome(undefined, query));
        }}>
          <button className="dir-g-icon" aria-label={t("Đăng xuất", "Sign out")}><LogOut /></button>
        </form>}
      </nav>
      {links.length > 0 && <nav className="zen-links" aria-label={t("Điều hướng chính", "Main navigation")}>
        {links.map(([pathname, label]) => <Link key={pathname} prefetch={false}
          href={{ pathname, query: { ...query, ...(pathname === "/catalogue" && filters.category ? { category: filters.category } : {}) } }}
          aria-current={path === pathname ? "page" : undefined}>{label}</Link>)}
      </nav>}
    </header>
  );
}
