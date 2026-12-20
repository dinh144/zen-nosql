import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import CatalogueSignIn from "./catalogue/sign-in";
import type { Filters } from "./catalogue/header";
import { ThemeLink } from "./theme";
import { ChatSlot } from "./assistant/placement";
import "./dir-g.css";
import "./landing.css";

export default function Landing({ query, catalogue }: { query: Pick<Filters, "lang" | "theme">; catalogue: boolean }) {
  const t = (vi: string, en: string) => query.lang === "en" ? en : vi;
  const studio = { pathname: "/", query: { ...query, studio: "1" } };
  const browse = { pathname: "/catalogue", query };
  return <div className="dir-g landing">
    <header>
      <span className="dir-g-brand"><img src="/brand/mark.svg" alt="" />zen</span>
      <nav aria-label={t("Tùy chọn", "Preferences")}>
        {catalogue && <ChatSlot />}
        <Link className="dir-g-icon" href={{ pathname: "/", query: { ...query, lang: t("en", "vi") } }}>{t("EN", "VI")}</Link>
        <ThemeLink path="/" query={query} />
        <CatalogueSignIn {...query} />
      </nav>
    </header>
    <main>
      <section className="welcome-desk">
        <picture>
          <source media="(max-width: 680px)" srcSet="/desk-mobile.webp" />
          <img src="/desk.webp" alt={t("Bàn làm việc cạnh cửa sổ với đèn, bàn phím và chậu cây", "A window-side desk with a lamp, keyboard and plant")} fetchPriority="high" />
        </picture>
        <div>
          <h1>{t("Góc làm việc,", "Your desk,")}<br /><em>{t("theo ý bạn.", "your way.")}</em></h1>
          <p>{t("Chụp góc bàn của bạn. zen gợi ý những món hợp nhau trong tầm tiền bạn chọn.", "Take a photo of your desk. zen suggests pieces that work together and fit your budget.")}</p>
          <div className="welcome-actions">
            <CatalogueSignIn {...query} create />
            <Link href={studio}>{t("Thử bàn mẫu", "Try a sample desk")} <ArrowUpRight /></Link>
          </div>
        </div>
      </section>
      {catalogue && <section className="welcome-products">
        <div>
          <h2><Link href={browse}>{t("Khám phá danh mục", "Explore the catalogue")} <ArrowUpRight /></Link></h2>
          <p>{t("Tìm món tương tự bằng ảnh hoặc đăng nhập để hỏi zen về giá và hàng còn sẵn.", "Search by photo or sign in to ask zen about prices and availability.")}</p>
        </div>
        {([ ["lamp", "item-0", "Đèn bàn", "Lamps"], ["mouse", "category-mouse", "Chuột", "Mice"], ["plant", "category-plant", "Cây xanh", "Plants"] ] as const).map(([category, image, vi, en]) =>
          <Link key={category} href={{ ...browse, query: { ...query, category } }}><img src={`/${image}.webp`} alt="" />{t(vi, en)}</Link>)}
      </section>}
    </main>
  </div>;
}
