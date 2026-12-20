import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { KPI } from "@/components/dashboardblocks/kpi";
import { ReportValue, SalesChart } from "./sales-chart";
import { adminExcludeInput } from "../../lib/forms/queries";
import { Scene } from "../theme";
import { redirect } from "next/navigation";
import { pageTitle } from "../page-title";
import { ValidatedForm } from "../seller/validated-form";
import { RoleShell } from "../seller/role-shell";
import { preferences, requireRole } from "../navigation";
import { ChevronDown, RefreshCw } from "lucide-react";
import { adminReport } from "../../lib/reports";
import { labels } from "../../lib/model";
import { priceFormatter } from "../catalogue/display";
import WeekEnd from "./week-end";
import Evidence from "./evidence";
import OrderFeedPanel from "../order-feed-panel";
import "../dir-g.css";
import "./market.css";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Tổng quan quản trị", "Marketplace overview");
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ lang?: string; theme?: string; end?: string; endText?: string; exclude?: string; notice?: string }> }) {
  const params = await searchParams;
  await requireRole("admin", params);
  const en = params.lang === "en";
  const money = priceFormatter(en);
  const lang = en ? "en" : "vi";
  const { theme } = preferences(params);
  const t = (vi: string, english: string) => en ? english : vi;
  const number = (value: number) => value.toLocaleString(en ? "en-GB" : "vi-VN");
  const average = new Intl.NumberFormat(en ? "en-GB" : "vi-VN", { maximumFractionDigits: 2 });
  const usd = new Intl.NumberFormat(en ? "en-GB" : "vi-VN", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  const exclude = adminExcludeInput.parse(params.exclude);
  const latest = "/admin?lang=" + lang + "&theme=" + theme + (exclude ? "&exclude=1" : "");
  if (params.endText !== undefined) {
    const typed = typeof params.endText === "string" && /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(params.endText);
    redirect(typed ? latest + "&end=" + typed[3] + "-" + typed[2] + "-" + typed[1] : latest + "&notice=date");
  }
  const report = await adminReport(new Date(), params.end, exclude).catch(() => null);
  if (report && params.end !== undefined && !report.selected) redirect(latest + "&notice=date");
  const end = report ? (report.selected ? report.end : undefined) : params.end;
  const filters: Record<string, string> = exclude ? { exclude: "1" } : {};
  if (typeof end === "string" && /^\d{4}-\d\d-\d\d$/.test(end)) filters.end = end;
  const refresh = latest + (filters.end ? "&end=" + filters.end : "");
  if (!report) return (
    <Scene className="dir-g market" lang={lang}>
      <RoleShell role="admin" path="/admin" query={{ lang, theme }} filters={filters}>
      <div className="market-wrap" id="market-report">
        <div className="market-row market-title">
          <div>
            <h1>{t("Tổng quan zen", "Marketplace overview")}</h1>
            <p role="alert">{t("Chưa tải được báo cáo. Vui lòng thử lại.", "Couldn’t load the report. Please try again.")}</p>
          </div>
          <a className="dir-g-button" href={refresh}><RefreshCw />{t("Thử lại", "Retry")}</a>
        </div>
        <OrderFeedPanel en={en} />
      </div>
      </RoleShell>
    </Scene>
  );
  const { days, top, shops, costs, now } = report;
  const paid = days.reduce((n, d) => n + d.count, 0);
  const held = days.reduce((n, d) => n + d.held, 0);
  const short = (date: string) => date.slice(8) + "/" + date.slice(5, 7);
  const range = en
    ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" })
      .formatRange(new Date(days[0].date), new Date(days[6].date))
    : [days[0], days[6]].map(day => short(day.date) + "/" + day.date.slice(0, 4)).join(" – ");
  const time = now.toLocaleTimeString(en ? "en-GB" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const empty = t("Không có dữ liệu trong tuần này.", "No data for the selected week.");
  const operations = {
    photo: t("Phân tích ảnh", "Photo analysis"), correction: t("Sửa nhãn", "Label correction"),
    comparison: t("So sánh tìm kiếm", "Search comparison"), index: t("Lập chỉ mục", "Indexing"),
    catalogue: t("Hỏi về sản phẩm", "Product questions"), "set-edit": t("Chỉnh bộ sản phẩm", "Set edits"),
  };
  return (
    <Scene className="dir-g market" lang={lang}>
      <RoleShell role="admin" path="/admin" query={{ lang, theme }} filters={filters}>
      <div className="market-wrap" id="market-report">
        <div className="market-row market-title">
          <div>
            <h1>{t("Tổng quan zen", "Marketplace overview")}</h1>
            <p>{range} · {t("Cập nhật", "Updated")} {time} (UTC+7)</p>
          </div>
          <div className="market-tools">
            <a className="market-evidence-link" href="#mongodb-evidence">{t("Đến phần kiểm chứng MongoDB", "Jump to MongoDB evidence")}</a>
            <a className="dir-g-button" href={refresh}><RefreshCw />{t("Cập nhật", "Refresh")}</a>
          </div>
        </div>
        <div className="market-feed"><OrderFeedPanel en={en} /></div>
        {params.notice === "date" && <p role="alert">{t("Ngày đã chọn không hợp lệ hoặc sau hôm nay. Đang xem tuần gần nhất.", "Invalid or future date. Showing the latest week.")}</p>}
        <ValidatedForm kind="week" today={report.today} lang={lang} className="market-week" action="/admin">
          <input type="hidden" name="lang" value={lang} />
          <input type="hidden" name="theme" value={theme} />
          <label htmlFor="week-end">{t("Ngày kết thúc tuần báo cáo", "Week ending")}</label>
          <WeekEnd key={report.end} end={report.end} today={report.today} en={en} />
          <Button type="submit" className="dir-g-button">{t("Xem tuần", "View week")}</Button>
          <label className="market-exclude"><Checkbox name="exclude" value="1" defaultChecked={exclude} /> {t("Loại đơn thanh toán thử qua Stripe khỏi doanh thu", "Exclude Stripe test orders from sales")}</label>
          <div className="market-presets">
            <a className="market-evidence-link" href={latest + "&end=" + report.today}>{t("Hôm nay", "Today")}</a>
            {report.selected
              ? <a className="market-evidence-link" href={latest}>{t("Tuần gần nhất có doanh thu", "Latest week with sales")}</a>
              : <span>{report.hasLatest ? t("Tuần gần nhất có doanh thu", "Latest week with sales") : t("Chưa có doanh thu · 7 ngày qua", "No sales yet · Last seven days")}</span>}
          </div>
        </ValidatedForm>
        <div className="market-grid market-summary">
          <section className="dir-g-panel market-chart">
            <h2>{t("Đơn đã thanh toán", "Paid orders")}</h2>
            <KPI className="market-kpi"><ReportValue value={paid} en={en} /></KPI>
            <p>{t("Gồm cả đơn đã gửi hàng", "Includes shipped orders")}</p>
            <SalesChart days={days} en={en} />
            <details className="market-sales-data">
              <summary>{t("Xem bảng số liệu theo ngày", "View daily figures")}<ChevronDown aria-hidden="true" /></summary>
              <div className="market-daily" tabIndex={0} role="region" aria-label={t("Số liệu theo ngày", "Daily figures")}>
              <Table aria-label={t("Đơn đã thanh toán theo ngày", "Paid orders by day")}>
                <TableHeader><TableRow>
                  <TableHead>{t("Ngày", "Date")}</TableHead>
                  <TableHead>{t("Đơn đã thanh toán", "Paid orders")}</TableHead>
                  <TableHead>{t("Trung bình 7 ngày", "7-day average")}</TableHead>
                  <TableHead>{t("Lũy kế trong tuần", "Week to date")}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {days.map(day => <TableRow key={day.date}>
                    <TableCell><time dateTime={day.date}>{short(day.date)}</time></TableCell>
                    <TableCell>{number(day.count)}</TableCell>
                    <TableCell>{average.format(day.movingAverage)}</TableCell>
                    <TableCell>{number(day.cumulative)}</TableCell>
                  </TableRow>)}
                </TableBody>
              </Table>
              </div>
            </details>
          </section>
          <section className="dir-g-panel market-balance">
            <h2>{t("Doanh thu", "Gross sales")}</h2>
            <KPI className="market-kpi"><ReportValue value={days.reduce((n, d) => n + d.amount, 0)} en={en} money /></KPI>
            <p>{exclude ? t("Đã loại đơn thanh toán thử qua Stripe", "Stripe test orders excluded") : t("Gồm đơn thanh toán thử qua Stripe", "Stripe test orders included")} · {number(report.tests.count)} · {money(report.tests.amount)}</p>
            <Separator className="market-divider" />
            <h2>{t("Đang giữ hàng", "Reserved")} · {number(held)}</h2>
            <KPI className="market-kpi"><ReportValue value={days.reduce((n, d) => n + d.reserved, 0)} en={en} money /></KPI>
            <p>{t("Không tính vào doanh thu đã thanh toán", "Excluded from paid sales")}</p>
          </section>
        </div>
        <p>{t("Báo cáo dùng ngày đặt hàng (UTC+7) và trạng thái hiện tại. Nếu khách hủy sau đó, số đơn đang giữ của tuần đặt hàng sẽ giảm. Hoàn tiền ngoài hệ thống không làm giảm doanh thu gộp.",
          "We group orders by the date placed (UTC+7) and use their current status. Later cancellations reduce the reservation count for the original week. External refunds do not reduce gross sales.")}</p>
        <Evidence en={en} />
        <p>{t("Khi xóa tài khoản thủ công, chỉ hồ sơ và phiên đăng nhập bị xóa. Đơn hàng, giỏ hàng, thông tin góc bàn, lịch sử dùng AI và ảnh JPEG riêng tư vẫn còn. Hệ thống không tự xóa ảnh. Để khôi phục, cần bản sao lưu MongoDB và thư mục ảnh từ cùng thời điểm.",
          "Deleting an account manually removes only the profile and sign-in session. Orders, carts, saved desk details, AI usage history and private JPEG photos remain. Photos have no automatic expiry. To restore them, use database and photo backups from the same time.")}</p>
        <div className="market-grid">
          <section className="dir-g-panel">
            <h2>{t("Sản phẩm bán chạy", "Best sellers")}</h2>
            {!top.length && <p>{empty}</p>}
            {top.map((p) => <div className="market-line" key={p._id}>
              <img src={p.image} alt="" />
              <div>{p.name}<small>{labels[p.category][en ? 1 : 0]} · {p._id}</small></div>
              <b>{number(p.count)} {t("đã bán", "sold")}</b>
            </div>)}
          </section>
          <section className="dir-g-panel">
            <h2>{t("Doanh thu theo cửa hàng", "Sales by shop")}</h2>
            {!shops.length && <p>{empty}</p>}
            {shops.map((shop) => <div className="market-line" key={shop._id}>
              <span>{shop.name}</span><span className="market-rail"><span style={{ width: shop.amount / shops[0].amount * 100 + "%" }} /></span>
              <b>{money(shop.amount)}</b>
            </div>)}
          </section>
        </div>
        <section className="dir-g-panel" id="market-ai">
          <div className="market-row">
            <h2>{t("Chi phí AI ước tính", "Estimated AI spend")}</h2>
            <b>USD {usd.format(costs.reduce((n, c) => n + c.cost, 0))}</b>
          </div>
          <p>{t("Hệ thống ghi nhận các yêu cầu gửi đến Claude và Vertex, kể cả khi lập chỉ mục. Chi phí chỉ tính những lượt có số liệu sử dụng. Số lượt thiếu số liệu", "We record requests to Claude and Vertex, including indexing. Estimates cover only requests with reported usage. Requests missing usage data")} · {number(costs.reduce((n, c) => n + c.unmetered, 0))}</p>
          {!costs.length && <p>{empty}</p>}
          {costs.map(({ _id, cost, count, cacheHits }) => <div className="market-line" key={JSON.stringify(_id)}>
            <div>{short(_id.day)} · {operations[_id.operation]}<small>{_id.model}</small></div>
            <span>× {number(count)}{cacheHits > 0 && <small>{t("Dùng lại kết quả", "Cache hits")} · {number(cacheHits)}</small>}</span><b>USD {usd.format(cost)}</b>
          </div>)}
        </section>
        <p>{t("MongoDB · $facet đếm đơn trước khi $unwind tách từng món. $group tính doanh thu và chi phí AI riêng.",
          "MongoDB · $facet counts orders before $unwind splits lines. Separate $group stages total sales and AI spend.")}</p>
      </div>
      </RoleShell>
    </Scene>
  );
}
