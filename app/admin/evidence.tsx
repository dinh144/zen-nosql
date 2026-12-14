"use client";

import { useActionState } from "react";
import { Database } from "lucide-react";
import { inspect } from "./actions";
import { localTime } from "../order-states";

export default function Evidence({ en }: { en: boolean }) {
  const t = (vi: string, english: string) => en ? english : vi;
  const [result, run, pending] = useActionState(inspect, undefined);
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
      <p>{t("Tìm từ mô tả của đèn G4 và hiển thị cách tìm đã chạy. Thử giữ một món rồi hoàn tác giao dịch.",
        "Search using the G4 lamp description to see which method MongoDB uses. The test reserves one unit, then rolls back the reservation.")}</p>
      <div aria-live="polite">
        {result === null && <p>{t("Chưa kiểm tra được. Hãy thử lại.", "Check unavailable. Try again.")}</p>}
        {result && <>
        <p>{t("Quan sát lúc", "Observed at")} · {localTime(result.observedAt, en)}</p>
        <div className="market-readout">
          <div>
            <h3>{t("Tìm sản phẩm", "Product search")} · {result.sku}</h3>
            {result.retrieval ? <>
              <strong>{result.retrieval.hybrid ? "$rankFusion" : t("Chỉ từ khóa", "Text only")}</strong>
              <p>{t("Hạng từ khóa", "Text rank")} · {result.retrieval.words ?? "—"}</p>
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
            <h3>{t("Thử giữ hàng", "Test hold")} · {result.sku}</h3>
            {result.stock ? <>
              <strong>{t("Đã hoàn tác", "Rolled back")}</strong>
              <p>{t("Trước → trong giao dịch → sau hoàn tác", "Before → during → after rollback")}</p>
              <p>{t("Có thể bán", "Available")} · {result.stock.available} → {result.stock.nextAvailable} → {result.afterRollback?.available ?? "—"}</p>
              <p>{t("Đang giữ", "Reserved")} · {result.stock.held} → {result.stock.nextHeld} → {result.afterRollback?.held ?? "—"}</p>
              {result.afterRollback && (result.afterRollback.available !== result.stock.available || result.afterRollback.held !== result.stock.held) &&
                <p>{t("Kho đã thay đổi trong lúc kiểm tra.", "Stock changed during the check.")}</p>}
            </> : <p>{t("Không thể thử giữ hàng.", "Could not test the hold.")}</p>}
          </div>
        </div></>}
      </div>
    </section>
  );
}
