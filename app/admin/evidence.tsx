"use client";

import { useActionState } from "react";
import { Database } from "lucide-react";
import { inspect } from "./actions";

export default function Evidence({ en }: { en: boolean }) {
  const t = (vi: string, english: string) => en ? english : vi;
  const [result, run, pending] = useActionState(inspect, undefined);
  const fallback = t("Chưa có dữ liệu", "Unavailable");
  return (
    <section className="market-proof dir-g-panel">
      <div className="market-row">
        <h2><Database />{t("Kiểm chứng MongoDB", "MongoDB evidence")}</h2>
        <form action={run}>
          <button className="dir-g-button" disabled={pending}>
            {pending ? t("Đang kiểm tra…", "Checking…") : t("Chạy kiểm tra", "Run check")}
          </button>
        </form>
      </div>
      <p>{t("Dùng mô tả và véc-tơ đã lưu của đèn G4. Thử giữ một món rồi hoàn tác giao dịch, không tạo đơn hàng.",
        "Uses the stored G4 lamp description and vector. A one-unit hold is rolled back without creating an order.")}</p>
      <div aria-live="polite">
        {result === null && <p>{t("Chưa kiểm tra được. Hãy tải lại trang.", "Check unavailable. Reload the page.")}</p>}
        {result && <div className="market-readout">
          <div>
            <h3>{t("Tìm sản phẩm", "Product search")} · {result.sku}</h3>
            {result.retrieval ? <>
              <strong>{result.retrieval.hybrid ? "$rankFusion" : t("Chỉ từ khóa", "Text only")}</strong>
              <p>{t("Hạng từ khóa", "Text rank")} · {result.retrieval.words ?? "—"}</p>
              <p>{t("Hạng véc-tơ", "Vector rank")} · {result.retrieval.visual ?? "—"}</p>
            </> : <p>{t("Không có kết quả. Dùng G4 để thử kho.", "No result. Using G4 for the stock test.")}</p>}
          </div>
          <div>
            <h3>{t("Đơn hàng của cửa hàng", "Shop orders")} · explain</h3>
            {result.plan ? <>
              <strong>{result.plan.index ?? t("Không thấy chỉ mục", "No index reported")}</strong>
              <p>{t("Tài liệu đã đọc", "Documents examined")} · {result.plan.examined}</p>
              <p>{t("Kết quả trả về", "Returned")} · {result.plan.returned}</p>
            </> : <p>{fallback}</p>}
          </div>
          <div>
            <h3>{t("Thử giữ hàng", "Test hold")} · {result.sku}</h3>
            {result.stock ? <>
              <strong>{t("Đã hoàn tác", "Rolled back")}</strong>
              <p>{t("Có thể bán", "Available")} · {result.stock.available} → {result.stock.nextAvailable}</p>
              <p>{t("Đang giữ", "Reserved")} · {result.stock.held} → {result.stock.nextHeld}</p>
            </> : <p>{t("Không thể thử giữ hàng.", "Could not test the hold.")}</p>}
          </div>
        </div>}
      </div>
    </section>
  );
}
