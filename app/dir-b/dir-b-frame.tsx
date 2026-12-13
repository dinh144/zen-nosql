import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import "./dir-b.css";

export const dirBMoney = (value: number) => new Intl.NumberFormat("vi-VN").format(value) + " ₫";

export default function DirBFrame({ dark, catalogue = false, children }: {
  dark: boolean; catalogue?: boolean; children: ReactNode;
}) {
  const query = dark ? "?theme=dark" : "";
  const path = catalogue ? "/dir-b/catalogue" : "/dir-b";
  return <main className="dir-b" data-theme={dark ? "dark" : "light"} lang="vi">
    <header className="dir-b-header"><div>
      <Link href={"/dir-b" + query} className="dir-b-brand" aria-label="zen Studio">
        <img src="/brand/mark.svg" alt="" /><span>zen</span>
      </Link>
      <nav aria-label="Điều hướng Studio">
        <Link href={"/dir-b" + query} aria-current={catalogue ? undefined : "page"}>Studio</Link>
        <Link href={"/dir-b/catalogue" + query} aria-current={catalogue ? "page" : undefined}>Danh mục</Link>
      </nav>
      <Link href={path + (dark ? "" : "?theme=dark")} className="dir-b-icon"
        aria-label={dark ? "Giao diện sáng" : "Giao diện tối"} scroll={false}>{dark ? <Sun /> : <Moon />}</Link>
    </div></header>
    {children}
  </main>;
}
