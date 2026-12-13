"use client";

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
    <>
      <form onSubmit={ask}>
        <fieldset disabled={pending}>
          <legend>Câu hỏi về sản phẩm</legend>
          <p><label>Danh mục <select name="category">
            {categories.map((category) => <option key={category} value={category}>{labels[category][0]}</option>)}
          </select></label></p>
          <p><label>Câu hỏi <textarea name="question" maxLength={400} required /></label></p>
          <button type="submit" className="buy">Gửi câu hỏi</button>
        </fieldset>
      </form>
      <p role="status" className="zen-status">
        <ZenMark state={pending ? "reading" : "idle"} />
        {pending ? "Đang tra danh mục…" : result?.answer}
      </p>
      {result && result.citations.length > 0 && (
        <>
          {!result.hybrid && <p>Kết quả tìm theo từ khóa.</p>}
          <ul aria-label="Nguồn trong danh mục">
            {result.citations.map((item, index) => (
              <li key={item._id}><a href={"#nguon-" + index}>{item.name}</a></li>
            ))}
          </ul>
          {result.citations.map((item, index) => (
            <article key={item._id} id={"nguon-" + index}>
              <h2>{item.name}</h2>
              <dl>
                <dt>Người bán</dt><dd>{item.seller}</dd>
                {Object.entries(item.attributes).map(([key, value]) => (
                  <div key={key}><dt>{attributeLabels[key]}</dt><dd>{value}</dd></div>
                ))}
              </dl>
              <ul>{item.variants.map((v) => (
                <li key={v.sku}>SKU {v.sku} · {vnd.format(v.price)} · {
                  v.available === null ? "Chưa rõ tồn kho" : "Còn " + v.available
                }</li>
              ))}</ul>
            </article>
          ))}
        </>
      )}
    </>
  );
}
