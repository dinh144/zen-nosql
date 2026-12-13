import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import "./dir-g.css";

export const dirGMoney = (value: number) => new Intl.NumberFormat("vi-VN").format(value) + " ₫";

export default function DirGFrame({ dark, catalogue = false, live = false, children }: {
  dark: boolean; catalogue?: boolean; live?: boolean; children: ReactNode;
}) {
  const studio = live ? "/" : "/dir-g";
  const cataloguePath = live ? "/catalogue" : "/dir-g/catalogue";
  const themeQuery = (mode: boolean) => live ? (mode ? "?theme=dark" : "") : (mode ? "" : "?theme=light");
  const query = themeQuery(dark);
  const path = catalogue ? cataloguePath : studio;

  return <main className="dir-g" lang="vi" data-theme={dark ? "dark" : "light"} data-view={catalogue ? "catalogue" : "studio"}>
    <header className="dir-g-header">
      <Link href={studio + query} className="dir-g-brand" aria-label="zen Studio">
        <img src="/brand/mark.svg" alt="" /><span>zen</span>
      </Link>
      <nav aria-label="Điều hướng Studio">
        <Link href={studio + query} aria-current={catalogue ? undefined : "page"}>{live ? "Về Studio" : "Studio"}</Link>
        <Link href={cataloguePath + query} aria-current={catalogue ? "page" : undefined}>Danh mục</Link>
      </nav>
      <Link href={path + themeQuery(!dark)} className="dir-g-icon"
        aria-label={dark ? "Giao diện sáng" : "Giao diện tối"} scroll={false}>{dark ? <Sun /> : <Moon />}</Link>
    </header>
    {children}
  </main>;
}
