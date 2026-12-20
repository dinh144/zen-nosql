import { Button } from "../components/ui/button";
import Link from "next/link";
import { BuyerLink } from "./buyer-link";
import { PrimaryLinks } from "./primary-links";
import { ChatSlot } from "./assistant/placement";
import { redirect } from "next/navigation";
import { ThemeLink } from "./theme";
import { LogOut, ShoppingBag } from "lucide-react";
import { current, logout } from "../lib/auth";
import { qaEnabled } from "../lib/assistant/qa-contract";
import type { Role } from "../lib/model";
import "./navigation.css";

export type Preferences = { lang?: string; theme?: string };

export function preferences(params: Preferences) {
  const lang = params.lang === "en" ? "en" : "vi";
  const theme = params.theme === "dark" || params.theme === "light" ? params.theme : "system";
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
  const t = (vi: string, english: string) => en ? english : vi;
  const home = roleHome(role, query);
  return (
    <header className="zen-header">
      <Link className="dir-g-brand" href={home}><img src="/brand/mark.svg" alt="" />zen</Link>
      <nav className="zen-controls" aria-label={t("Tùy chọn", "Preferences")}>
        {qaEnabled() && (!role || role === "buyer") && <ChatSlot />}
        <Button variant="zen" nativeButton={false} render={<Link role="link" className="dir-g-icon" scroll={false} href={{ pathname: path, query: { ...filters, ...query, lang: t("en", "vi") } }} />}>{t("EN", "VI")}</Button>
        <ThemeLink path={path} query={{ ...filters, ...query }} />
        {role === "buyer" && <Button variant="zen" nativeButton={false} render={<BuyerLink role="link" className="dir-g-icon" href={{ pathname: "/cart", query }}
          prefetch={false} aria-label={t("Giỏ hàng", "Cart")} aria-current={path === "/cart" ? "page" : undefined} />}>
          <ShoppingBag />
        </Button>}
        {role && <form action={async () => {
          "use server";
          await logout();
          redirect(roleHome(undefined, query));
        }}>
          <Button variant="zen" type="submit" className="dir-g-icon" aria-label={t("Đăng xuất", "Sign out")}><LogOut /></Button>
        </form>}
      </nav>
      <PrimaryLinks role={role} path={path} query={query} catalogue={qaEnabled()} category={filters.category} />
    </header>
  );
}
