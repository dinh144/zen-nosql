"use client";

import { ArrowDownRight, ArrowUpRight, Search, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState, type FormEvent } from "react";
import { catalogueCopy, type Citation } from "../../lib/assistant/qa-contract";
import { categories, labels } from "../../lib/model";
import { ZenMark } from "../zen-mark";

const attributeLabels: Record<string, [string, string]> = {
  finish: ["Bề mặt", "Finish"], shade: ["Chụp đèn", "Shade"], width: ["Chiều rộng", "Width"], fit: ["Kiểu đeo", "Fit"],
  layout: ["Bố cục", "Layout"], grip: ["Kiểu cầm", "Grip"], back: ["Tựa lưng", "Backrest"], depth: ["Chiều sâu", "Depth"],
  tiers: ["Số tầng", "Tiers"], species: ["Loài", "Species"], surface: ["Chất liệu bề mặt", "Surface material"],
};
type Result = { answer: string; citations: Citation[]; hybrid: boolean };

export default function CatalogueQuestion({ locale }: { locale: "vi" | "en" }) {
  const language = locale === "en" ? 1 : 0;
  const t = (vi: string, en: string) => language ? en : vi;
  const vnd = new Intl.NumberFormat(t("vi-VN", "en"), { style: "currency", currency: "VND" });
  const insufficient = catalogueCopy[locale].insufficient;
  const reduced = useReducedMotion();
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const { category, question } = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setResult(null);
    try {
      const response = await fetch("/api/assistant/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept-Language": locale },
        body: JSON.stringify({ category, question }),
      });
      const data = await response.json();
      setResult(response.ok ? data : { answer: data.error ?? data.answer ?? insufficient, citations: [], hybrid: false });
    } catch {
      setResult({ answer: insufficient, citations: [], hybrid: false });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="dir-g-catalogue-grid">
      <form className="catalogue-query dir-g-panel" onSubmit={ask}>
        <fieldset className="dir-g-question" disabled={pending}>
          <h2><Search aria-hidden="true" /> {t("Tra sản phẩm", "Find products")}</h2>
          <label>{t("Danh mục", "Category")} <select name="category">
            {categories.map((category) => <option key={category} value={category}>{labels[category][language]}</option>)}
          </select></label>
          <label>{t("Câu hỏi", "Question")} <textarea name="question" maxLength={400} rows={4}
            placeholder={t("Ví dụ: Chuột nào còn hàng?", "Example: Which mice are in stock?")} required /></label>
          <button type="submit" className="dir-g-button">{t("Gửi câu hỏi", "Ask question")}</button>
        </fieldset>
      </form>
      <div className="dir-g-evidence" aria-busy={pending}>
        <section className="dir-g-panel dir-g-answer">
          <h2><Sparkles aria-hidden="true" /> {t("Câu trả lời", "Answer")}</h2>
          <p role="status" className="zen-status">
            {(pending || result) && <ZenMark state={pending ? "reading" : result?.citations.length ? "success" : "idle"} />}
            {pending ? t("Đang tra danh mục…", "Searching the catalogue…") : result?.answer}
          </p>
          {result && result.citations.length > 0 && (
            <details open>
              <summary>{result.citations.length} {t("nguồn sản phẩm", result.citations.length === 1 ? "product source" : "product sources")}</summary>
                {!result.hybrid && <p>{t("Kết quả tìm theo từ khóa.", "Keyword search results.")}</p>}
                <ul aria-label={t("Nguồn trong danh mục", "Catalogue sources")}>
                  {result.citations.map((item, index) => (
                    <li key={item._id}><a href={"#nguon-" + index}><span>{index + 1}</span>{item.name} · {item.attributes.finish} · {item.variants[0]?.sku}<ArrowDownRight /></a></li>
                  ))}
                </ul>
            </details>
          )}
        </section>
        {pending && <div className="dir-g-records catalogue-loading" aria-hidden="true"><span /><span /><span /></div>}
        {result && result.citations.length > 0 && (
          <div className="dir-g-records">
            {result.citations.map((item, index) => (
              <motion.article className="dir-g-panel" key={item._id} id={"nguon-" + index} tabIndex={-1}
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduced ? 0 : 0.18, delay: reduced ? 0 : index * 0.05 }}>
                {item.image && <img src={item.image} alt="" loading="lazy" />}
                <h2>{item.name}<ArrowUpRight aria-hidden="true" /></h2>
                <p className="dir-g-muted">{t("Người bán", "Seller")} · <strong>{item.seller}</strong></p>
                <ul>{item.variants.map((v) => (
                  <li key={v.sku} className="catalogue-variant">
                    <span>SKU {v.sku}</span><strong>{vnd.format(v.price)}</strong>
                    <small>{v.available === null ? t("Chưa rõ tồn kho", "Stock unknown") : t("Còn " + v.available, v.available + " in stock")}</small>
                  </li>
                ))}</ul>
                <details>
                  <summary>{t("Thông số", "Specifications")}</summary>
                  <dl>{Object.entries(item.attributes).map(([key, value]) => (
                    <div key={key}><dt>{attributeLabels[key]?.[language] ?? key}</dt><dd>{value}</dd></div>
                  ))}</dl>
                </details>
              </motion.article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
