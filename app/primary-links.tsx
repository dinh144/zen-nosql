import { Button } from "../components/ui/button";
import { BuyerLink } from "./buyer-link";
import { ChatSlot } from "./assistant/placement";
import type { Role } from "../lib/model";
import "./navigation.css";

export function PrimaryLinks({ role, path, query, catalogue, category }: {
  role?: Role; path: string; query: { lang: "vi" | "en"; theme: "dark" | "light" | "system" }; catalogue: boolean; category?: string;
}) {
  const t = (vi: string, english: string) => query.lang === "en" ? english : vi;
  const links: [string, string][] = [];
  if (role === "seller") {
    links.push(["/seller/inventory", t("Kho hàng", "Inventory")], ["/seller/orders", t("Đơn hàng", "Orders")]);
  } else if (role !== "admin") {
    links.push(["/", path === "/" ? "Studio" : t("Về Studio", "Back to Studio")]);
    if (catalogue) links.push(["/catalogue", t("Danh mục", "Catalogue")]);
    if (role === "buyer") links.push(["/scenes", t("Ảnh của tôi", "My photos")], ["/orders", t("Đơn hàng", "Orders")]);
  }
  return links.length > 0 && <nav className="zen-links" aria-label={t("Điều hướng chính", "Main navigation")}>
    {path === "/" && catalogue && <ChatSlot />}
    {links.map(([pathname, label]) => <Button variant="zen" nativeButton={false} key={pathname} render={<BuyerLink role="link" prefetch={false}
      href={{ pathname, query: { ...query, ...(!role && pathname === "/" ? { studio: "1" } : {}), ...(pathname === "/catalogue" && category ? { category } : {}) } }}
      aria-current={path === pathname ? "page" : pathname === "/catalogue" && path.startsWith("/products/") ? "location" : undefined} />}>{label}</Button>)}
  </nav>;
}
