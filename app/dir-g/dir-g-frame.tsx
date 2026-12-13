import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import "./dir-g.css";

export const dirGMoney = (value: number) => new Intl.NumberFormat("vi-VN").format(value) + " ₫";

export default function DirGFrame({ dark, catalogue = false, children }: {
  dark: boolean; catalogue?: boolean; children: ReactNode;
}) {
  const query = dark ? "" : "?theme=light";
  const path = catalogue ? "/dir-g/catalogue" : "/dir-g";

  return <main className="dir-g" data-theme={dark ? "dark" : "light"} data-view={catalogue ? "catalogue" : "studio"}>
    <header className="dir-g-header">
      <Link href={"/dir-g" + query} className="dir-g-brand" aria-label="zen Studio">
        <img src="/brand/mark.svg" alt="" /><span>zen</span>
      </Link>
      <nav aria-label="Điều hướng Studio">
        <Link href={"/dir-g" + query} aria-current={catalogue ? undefined : "page"}>Studio</Link>
        <Link href={"/dir-g/catalogue" + query} aria-current={catalogue ? "page" : undefined}>Danh mục</Link>
      </nav>
      <Link href={path + (dark ? "?theme=light" : "")} className="dir-g-icon"
        aria-label={dark ? "Giao diện sáng" : "Giao diện tối"} scroll={false}>{dark ? <Sun /> : <Moon />}</Link>
    </header>
    {children}
  </main>;
}
