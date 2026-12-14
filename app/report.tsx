"use client";
import {
  CalendarDays,
  Sparkles,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { useState, useTransition } from "react";
import type { Report } from "../lib/reports";
import { labels } from "../lib/model";
import { totalPrice } from "../lib/match";
import { catalogPage } from "./actions";
import { stateNames } from "./cart";
import { priceFormatter } from "./catalogue/display";
export default function Overview({
  report,
  lang,
}: {
  report: Report;
  lang: number;
}) {
  const [data, setData] = useState(report);
  const [loading, run] = useTransition();
  const t = (vi: string, en: string) => (lang ? en : vi);
  const money = priceFormatter(!!lang);
  function move(page: number) {
    run(async () => {
      const next = await catalogPage(page);
      if (next) setData(next);
    });
  }
  if (data.kind === "seller")
    return (
      <main id="main" className="overview seller">
        <div className="reportHead">
          <h1>
            {t("Cửa hàng", "Shop")} {data.name}
          </h1>
          <span>
            {data.count} {t("sản phẩm", "products")}
          </span>
        </div>
        <nav className="seller-jump" aria-label={t("Điều hướng cửa hàng", "Shop navigation")}>
          <a href="#seller-catalog">{t("Danh mục", "Catalogue")}</a>
          <a href="#seller-orders">{t("Đơn gần đây", "Recent orders")}</a>
        </nav>
        <section id="seller-catalog">
          <div className="split">
            <h2>{t("Danh mục", "Catalogue")}</h2>
            <div className="split">
              <button
                className="icon theme"
                aria-label={t("Trang trước", "Previous page")}
                disabled={!data.page || loading}
                onClick={() => move(data.page - 1)}
              >
                <ChevronLeft />
              </button>
              <span aria-live="polite">
                {data.page + 1} / {Math.ceil(data.count / 10)}
              </span>
              <button
                className="icon theme"
                aria-label={t("Trang sau", "Next page")}
                disabled={loading || (data.page + 1) * 10 >= data.count}
                onClick={() => move(data.page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          {data.rows.map((p) => (
            <div key={p._id} className="rank">
              <img src={p.images[0]} alt="" className="report-thumb" />
              <div>
                {labels[p.category][lang]} {p.name}
                <small>{p.variants.map((v) => v.sku).join(" · ")}</small>
              </div>
              <b>
                {money(p.variants[0].price)}
                <small>
                  {p.available} {t("món còn lại", "in stock")}
                </small>
              </b>
            </div>
          ))}
        </section>
        <section id="seller-orders">
          <h2>{t("Đơn gần đây", "Recent orders")}</h2>
          {data.sales.map((o) => (
            <div className="rank" key={o._id}>
              <div>
                {o._id.slice(0, 8)} · {stateNames[o.state][lang]}{o.stripeTest && t(" · Stripe thử nghiệm", " · Stripe test")}
                <small>
                  {o.lines.map((l) => l.sku + " × " + l.qty).join(", ")}
                </small>
              </div>
              <b>
                {money(totalPrice(o.lines))}
                <small>
                  {o.created.toLocaleDateString(lang ? "en-GB" : "vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}
                </small>
              </b>
            </div>
          ))}
        </section>
      </main>
    );
  const max = Math.max(1, ...data.days.map((d) => d.count));
  const short = (s: string) => s.slice(5).split("-").reverse().join("/");
  return (
    <main id="main" className="overview admin">
      <div className="reportHead">
        <h1>{t("Tổng quan zen", "zen overview")}</h1>
        <span>
          <CalendarDays />
          {short(data.days[0].date)} – {short(data.days[6].date)} ·{" "}
          {data.days[6].date.slice(0, 4)}
        </span>
      </div>
      <section className="orders">
        <h2>{t("Số đơn đã thanh toán theo ngày", "Daily paid orders")}</h2>
        <div className="metric">
          {data.days
            .reduce((n, d) => n + d.count, 0)
            .toLocaleString(lang ? "en-US" : "vi-VN")}{" "}
          <small>{t("đơn hàng", "orders")}</small>
        </div>
        <p>{t("Đơn Stripe thử nghiệm", "Stripe test orders")} · {data.tests.count} · {money(data.tests.amount)}</p>
        <div className="chart">
          {data.days.map((d) => (
            <div
              key={d.date}
              className="day"
              style={{ height: (d.count / max) * 95 + "%" }}
            >
              <b>{d.count}</b>
              <span>{short(d.date)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="ranking">
        <h2>{t("Sản phẩm bán chạy", "Best sellers")}</h2>
        {data.top.map((p, i) => (
          <div key={p._id} className="rank">
            <span>0{i + 1}</span>
            <img src={p.image} alt="" className="report-thumb" />
            <div>
              {labels[p.category][lang]} {p.name}
              <small>{p._id}</small>
            </div>
            <b>
              {p.count}
              <small>{t("đã bán", "sold")}</small>
            </b>
          </div>
        ))}
      </section>
      <section className="usage">
        <div>
          <h2>
            <Sparkles />
            {t("Chi phí AI", "AI spend")}
          </h2>
          <div className="metric">
            ${data.costs.reduce((n, d) => n + d.cost, 0).toFixed(3)}
          </div>
        </div>
        <div>
          {data.costs.map((c) => (
            <div key={c._id.day + c._id.model + c._id.operation} className="line">
              <span>
                {short(c._id.day)} · {{
                  photo: t("Phân tích ảnh", "Photo analysis"),
                  correction: t("Sửa nhãn", "Label correction"),
                  "set-edit": t("Điều chỉnh bộ sản phẩm", "Set adjustments"),
                  comparison: t("So sánh tìm kiếm", "Search comparison"), index: t("Lập chỉ mục", "Indexing"),
                  catalogue: t("Hỏi về sản phẩm", "Product questions"),
                }[c._id.operation]}
              </span>
              <small>× {c.count}{c.cacheHits > 0 && ` · ${t("Dùng lại kết quả", "Cache hits")} ${c.cacheHits}`}</small>
              <b>${c.cost.toFixed(4)}</b>
            </div>
          ))}
        </div>
      </section>
      <section className="revenue">
        <h2>{t("Doanh thu theo cửa hàng", "Revenue by seller")}</h2>
        {data.shops.map((s) => (
          <div key={s._id} className="line">
            <strong>{s.name}</strong>
            <div className="rail">
              <div
                style={{ width: (s.amount / data.shops[0].amount) * 100 + "%" }}
              />
            </div>
            <b>{money(s.amount)}</b>
          </div>
        ))}
      </section>
    </main>
  );
}
