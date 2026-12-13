"use client";

import { ArrowDownRight, ArrowUpRight, Search, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState, type FormEvent } from "react";
import { insufficient, type Citation } from "../../lib/assistant/qa-contract";
import { categories, labels } from "../../lib/model";
import { ZenMark } from "../zen-mark";

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const attributeLabels: Record<string, string> = {
  finish: "Bề mặt", shade: "Chụp đèn", width: "Chiều rộng", fit: "Kiểu đeo",
  layout: "Bố cục", grip: "Kiểu cầm", back: "Tựa lưng", depth: "Chiều sâu",
  tiers: "Số tầng", species: "Loài", surface: "Chất liệu bề mặt",
};
type Result = { answer: string; citations: Citation[]; hybrid: boolean };

export default function CatalogueQuestion() {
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, question }),
      });
      const data = await response.json();
      setResult(response.ok ? data : { answer: data.error ?? insufficient, citations: [], hybrid: false });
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
          <h2><Search aria-hidden="true" /> Tra sản phẩm</h2>
          <label>Danh mục <select name="category">
            {categories.map((category) => <option key={category} value={category}>{labels[category][0]}</option>)}
          </select></label>
          <label>Câu hỏi <textarea name="question" maxLength={400} rows={4} placeholder="Ví dụ: Chuột nào còn hàng?" required /></label>
          <button type="submit" className="dir-g-button">Gửi câu hỏi</button>
        </fieldset>
      </form>
      <div className="dir-g-evidence" aria-busy={pending}>
        <section className="dir-g-panel dir-g-answer">
          <h2><Sparkles aria-hidden="true" /> Câu trả lời</h2>
          <p role="status" className="zen-status">
            {(pending || result) && <ZenMark state={pending ? "reading" : result?.citations.length ? "success" : "idle"} />}
            {pending ? "Đang tra danh mục…" : result?.answer}
          </p>
          {result && result.citations.length > 0 && (
            <details open>
              <summary>{result.citations.length} nguồn sản phẩm</summary>
                {!result.hybrid && <p>Kết quả tìm theo từ khóa.</p>}
                <ul aria-label="Nguồn trong danh mục">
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
                {item.image && <img src={item.image} alt="" />}
                <h2>{item.name}<ArrowUpRight aria-hidden="true" /></h2>
                <p className="dir-g-muted">Người bán · <strong>{item.seller}</strong></p>
                <ul>{item.variants.map((v) => (
                  <li key={v.sku} className="catalogue-variant">
                    <span>SKU {v.sku}</span><strong>{vnd.format(v.price)}</strong>
                    <small>{v.available === null ? "Chưa rõ tồn kho" : "Còn " + v.available}</small>
                  </li>
                ))}</ul>
                <details>
                  <summary>Thông số</summary>
                  <dl>{Object.entries(item.attributes).map(([key, value]) => (
                    <div key={key}><dt>{attributeLabels[key]}</dt><dd>{value}</dd></div>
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
