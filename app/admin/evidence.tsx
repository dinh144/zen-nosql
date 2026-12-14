"use client";

import { useActionState } from "react";
import { Database } from "lucide-react";
import { compare, inspect, race } from "./actions";
import { localTime } from "../order-states";

export default function Evidence({ en }: { en: boolean }) {
  const t = (vi: string, english: string) => en ? english : vi;
  const [result, run, pending] = useActionState(inspect, undefined);
  const [comparison, search, searching] = useActionState(compare, undefined);
  const [stock, compete, racing] = useActionState(race, undefined);
  const fallback = t("Chưa có dữ liệu", "Unavailable");
  return (
    <section className="market-proof dir-g-panel" id="mongodb-evidence" aria-labelledby="mongodb-evidence-title" tabIndex={-1}>
      <div className="market-row">
        <h2 id="mongodb-evidence-title"><Database />{t("Kiểm chứng MongoDB", "MongoDB evidence")}</h2>
        <form action={run} onSubmit={event => { if (pending) event.preventDefault(); }}>
          <button className="dir-g-button" aria-disabled={pending}>
            {pending ? t("Đang kiểm tra…", "Checking…") : result ? t("Chạy lại", "Run again") : t("Chạy kiểm tra", "Run check")}
          </button>
        </form>
      </div>
      <p>{t("Hệ thống dùng véc-tơ đã lưu của đèn G4 để tìm lại chính sản phẩm này và kiểm tra chỉ mục. Sau đó, hệ thống thử giữ một món rồi hoàn tác giao dịch.",
        "This checks the search indexes. We search for lamp G4 using its stored vector. Then we reserve one unit and undo the reservation.")}</p>
      <div aria-live="polite">
        {result === null && <p>{t("Chưa kiểm tra được. Hãy thử lại.", "Check unavailable. Try again.")}</p>}
        {result && <>
        <p>{t("Quan sát lúc", "Observed at")} · {localTime(result.observedAt, en)}</p>
        <div className="market-readout">
          <div>
            <h3>{t("Tìm sản phẩm", "Product search")} · {result.sku}</h3>
            {result.retrieval ? <>
              <strong>{result.retrieval.hybrid ? "$rankFusion" : t("Chỉ từ khóa", "Keyword only")}</strong>
              <p>{t("Hạng từ khóa", "Keyword rank")} · {result.retrieval.words ?? "—"}</p>
              {result.retrieval.hybrid && <p>{t("Hạng véc-tơ", "Vector rank")} · {result.retrieval.visual ?? "—"}</p>}
            </> : <p>{t("Không có kết quả. Dùng G4 để thử kho.", "No result. Using G4 for the stock test.")}</p>}
          </div>
          <div>
            <h3>{t("Đơn hàng của cửa hàng", "Shop orders")} · explain</h3>
            {result.plan ? <>
              <strong>{result.plan.index ?? t("Không thấy chỉ mục", "No index reported")}</strong>
              <p>{t(`${result.plan.examined} tài liệu đã đọc → ${result.plan.returned} kết quả`,
                `${result.plan.examined} documents examined → ${result.plan.returned} results`)}</p>
            </> : <p>{fallback}</p>}
          </div>
          <div>
            <h3>{t("Thử giữ hàng", "Test reservation")} · {result.sku}</h3>
            {result.stock ? <>
              <strong>{t("Đã hoàn tác", "Rolled back")}</strong>
              <p>{t("Trước → trong giao dịch → sau hoàn tác", "Before → during → after rollback")}</p>
              <p>{t("Có thể bán", "Available")} · {result.stock.available} → {result.stock.nextAvailable} → {result.afterRollback?.available ?? "—"}</p>
              <p>{t("Đang giữ", "Reserved")} · {result.stock.held} → {result.stock.nextHeld} → {result.afterRollback?.held ?? "—"}</p>
              {result.afterRollback && (result.afterRollback.available !== result.stock.available || result.afterRollback.held !== result.stock.held) &&
                <p>{t("Kho đã thay đổi trong lúc kiểm tra.", "Stock changed during the check.")}</p>}
            </> : <p>{t("Không thể thử giữ hàng.", "Could not test the reservation.")}</p>}
          </div>
        </div></>}
      </div>
      <div className="market-row market-compare">
        <div>
          <h3>{t("Hai lượt đặt giữ, một món cuối cùng", "Two reservations, one unit")}</h3>
          <p>{t("Hai giao dịch cùng thử giữ món cuối cùng theo quy tắc đặt hàng. Hệ thống sẽ xóa mã sản phẩm thử sau khi kiểm tra.",
            "Two transactions try to reserve the last unit at once using the same stock check as checkout. We delete the test item afterwards.")}</p>
        </div>
        <form action={compete} onSubmit={event => { if (racing) event.preventDefault(); }}>
          <button className="dir-g-button" aria-disabled={racing}>
            {racing ? t("Đang thử…", "Testing…") : t("Thử giữ đồng thời", "Run last-unit race")}
          </button>
        </form>
      </div>
      <div className="market-race" aria-live="polite">
        {stock === null && <p>{t("Chưa xác nhận được kết quả hoặc việc xóa mã sản phẩm thử.", "Could not confirm the result or removal of the test item.")}</p>}
        {stock && !racing && <>
          <p><strong>{t(`Thành công ${stock.wins} · Xung đột ${stock.conflicts}`, `Successful ${stock.wins} · Conflicts ${stock.conflicts}`)}</strong></p>
          <p>{t("Có thể bán", "Available")} 1 → {stock.available} · {t("Đang giữ", "Reserved")} 0 → {stock.held}</p>
          <p>{t("Đã xóa mã thử", "Test SKU removed")} · {stock.sku}</p>
        </>}
      </div>
      <div className="market-row market-compare">
        <div>
          <h3>{t("So sánh thứ hạng", "Compare rankings")}</h3>
          <p>{t("Mỗi lần so sánh, Vertex tạo véc-tơ mới từ cùng cụm từ tìm kiếm chuột máy tính.",
            "Each comparison asks Vertex to create a new vector from the same search terms for a computer mouse.")}</p>
        </div>
        <form action={search} onSubmit={event => { if (searching) event.preventDefault(); }}>
          <button className="dir-g-button" aria-disabled={searching}>
            {searching ? t("Đang so sánh…", "Comparing…") : t("So sánh trực tiếp", "Compare live")}
          </button>
        </form>
      </div>
      <div aria-live="polite">
        {comparison === null && <p>{fallback}</p>}
        {comparison && !searching && <>
          <p>“{comparison.query}” · {localTime(comparison.observedAt, en)}</p>
          <div className="market-rankings">
            {(["keywords", "hybrid"] as const).map(method => {
              const hits = comparison[method];
              return <div key={method}>
                <h4>{method === "keywords" ? t("Chỉ từ khóa", "Keyword only") : "$rankFusion"}</h4>
                {!hits ? <p>{method === "keywords" ? fallback : t("Chưa tạo được véc-tơ hoặc chưa chạy được tìm kiếm kết hợp.",
                  "Could not create the vector or combine the search results.")}</p>
                  : !hits.length ? <p>{t("Không có kết quả", "No results")}</p>
                  : <ol>{hits.map(hit => <li key={hit.sku}>
                    <b>{hit.sku}</b> · {hit.name}
                    {method === "hybrid" && <small>{t("Từ khóa", "Keyword")} {hit.words ?? "—"} · {t("Véc-tơ", "Vector")} {hit.visual ?? "—"}</small>}
                  </li>)}</ol>}
              </div>;
            })}
          </div>
          {comparison.hybrid?.length ? <p>{t("Các kết quả cùng điểm có cùng hạng. Dấu — nghĩa là sản phẩm không nằm trong 40 kết quả đầu của cách tìm đó.",
            "Tied scores share a rank. A dash means the product was outside the top 40 for that search method.")}</p> : null}
        </>}
      </div>
    </section>
  );
}
