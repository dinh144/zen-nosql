"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChartColumn, Database, LogOut, Moon, Package, ReceiptText, Sparkles, Sun, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { useAppearance } from "../theme";

type Props = {
  role: "seller" | "admin";
  path: string;
  query: Record<string, string>;
  filters?: Record<string, string>;
  signOut: () => Promise<void>;
  children: ReactNode;
};

export function RoleSidebar({ defaultOpen, ...props }: Props & { defaultOpen: boolean }) {
  return <SidebarProvider className="zen-role-shell" defaultOpen={defaultOpen}>
    <RoleSidebarBody {...props} />
  </SidebarProvider>;
}

function RoleSidebarBody({ role, path, query, filters, children, signOut }: Props) {
  const { isMobile, open, openMobile, setOpenMobile } = useSidebar();
  const { dark, next, setTheme } = useAppearance();
  const trigger = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const [section, setSection] = useState("");
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const en = query.lang === "en";
  const t = (vi: string, english: string) => en ? english : vi;
  const navName = t("Điều hướng chính", "Main navigation");

  useEffect(() => {
    const update = () => setSection(window.location.hash);
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    if (wasOpen.current && !openMobile && isMobile) trigger.current?.focus();
    wasOpen.current = openMobile;
  }, [openMobile, isMobile]);

  const sections = role === "seller" ? [
    { href: "/seller/inventory", label: t("Kho hàng", "Inventory"), Icon: Package },
    { href: "/seller/orders", label: t("Đơn hàng", "Orders"), Icon: ReceiptText },
  ] : [
    { href: "#market-report", label: t("Báo cáo", "Reports"), Icon: ChartColumn },
    { href: "#mongodb-evidence", label: t("Kiểm chứng MongoDB", "MongoDB evidence"), Icon: Database },
    { href: "#market-ai", label: t("Chi phí AI", "AI usage"), Icon: Sparkles },
  ];
  const currentQuery = { ...filters, ...query };
  const sectionHash = role === "admin" ? section || undefined : undefined;
  const localeHref = { pathname: path, query: { ...currentQuery, lang: en ? "vi" : "en" }, hash: sectionHash };
  const themeHref = { pathname: path, query: { ...currentQuery, theme: next }, hash: sectionHash };
  const brand = role === "admin" ? "/admin" : "/seller/inventory";
  const themeLabel = dark ? t("Giao diện sáng", "Light theme") : t("Giao diện tối", "Dark theme");
  return <>
    <Sidebar collapsible="icon" mobileTitle={navName}
      mobileDescription={t("Chuyển trang và thay đổi tùy chọn tài khoản.", "Switch pages and change account preferences.")}>
      <SidebarHeader className="zen-role-sidebar-header">
        <Link href={{ pathname: brand, query }} className="zen-role-brand" aria-label="zen">
          <img src="/brand/mark.svg" alt="" /><span className="zen-role-label">zen</span>
        </Link>
        {isMobile && <Button type="button" variant="ghost" size="icon" className="zen-role-close"
          aria-label={t("Đóng điều hướng", "Close navigation")} onClick={() => setOpenMobile(false)}><X /></Button>}
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label={navName}>
          <SidebarMenu className="zen-role-menu" role="list">{sections.map(({ href, label, Icon }) => {
            const active = role === "seller" ? path === href : (section || "#market-report") === href;
            const props = {
              "aria-label": label,
              "aria-current": active ? (role === "seller" ? "page" : "location") as "page" | "location" : undefined,
              onClick: () => { if (isMobile) setOpenMobile(false); },
            };
            return <SidebarMenuItem key={href}>
              <SidebarMenuButton className="zen-role-menu-button" isActive={active} tooltip={label}
                render={role === "seller" ? <Link href={{ pathname: href, query }} {...props} /> : <a href={href} {...props} />}>
                <Icon aria-hidden="true" /><span className="zen-role-label">{label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>;
          })}</SidebarMenu>
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <div className="zen-role-preferences" role="group" aria-label={t("Tùy chọn", "Preferences")}>
          <Link className={buttonVariants({ variant: "ghost", className: "zen-role-control" })}
            scroll={false} onNavigate={() => { if (isMobile) setOpenMobile(false); }}
            href={localeHref}>
            {en ? "VI" : "EN"}
          </Link>
          <Link className={buttonVariants({ variant: "ghost", className: "zen-role-control" })} aria-label={themeLabel}
            scroll={false} onNavigate={() => setTheme(next)} href={themeHref}>
            {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </Link>
          <form action={signOut}>
            <Button type="submit" variant="ghost" className="zen-role-control" aria-label={t("Đăng xuất", "Sign out")}>
              <LogOut aria-hidden="true" />
            </Button>
          </form>
        </div>
      </SidebarFooter>
    </Sidebar>
    <div className="zen-role-content">
        <nav className="zen-role-fallback" hidden={hydrated} aria-label={navName}>
          {sections.map(({ href, label }) => <Link key={href}
            aria-current={role === "seller" && href === path ? "page" : undefined}
            href={role === "seller" ? { pathname: href, query } : href}>{label}</Link>)}
          <Link href={localeHref}>{en ? "VI" : "EN"}</Link>
          <Link href={themeHref}>{themeLabel}</Link>
          <form action={signOut}><Button type="submit" variant="outline">
            {t("Đăng xuất", "Sign out")}
          </Button></form>
        </nav>
      <SidebarTrigger ref={trigger} type="button" className="zen-role-toggle"
        aria-expanded={isMobile ? openMobile : open} aria-haspopup={isMobile ? "dialog" : undefined}
        aria-label={t("Bật/tắt thanh điều hướng", "Toggle navigation")} />
      {children}
    </div>
  </>;
}
