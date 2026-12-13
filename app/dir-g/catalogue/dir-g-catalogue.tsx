"use client";

import { useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, Search, Sparkles } from "lucide-react";
import { insufficient, type Citation } from "../../../lib/assistant/qa-contract";
import { categories, labels, type Category } from "../../../lib/model";
import type { SetSlot } from "../../../lib/match";
import DirGFrame, { dirGMoney as money } from "../dir-g-frame";

const exampleQuestion = "Các đèn bàn trong bộ mẫu có giá bao nhiêu?";
type Source = {
  id: string; name: string; image?: string; seller: string;
  variants: Citation["variants"];
  attributes?: Citation["attributes"];
};
type Answer = { text: string; sources: Source[]; example?: boolean };

export default function DirGCatalogue({ dark, live, sample }: { dark: boolean; live: boolean; sample: SetSlot[] }) {
  const lamp = sample.find((slot) => slot.category === "lamp");
  const examples: Source[] = (lamp?.offers ?? []).slice().sort((a, b) => a.price - b.price).slice(0, 3).map((offer) => ({
    id: offer.sku, name: offer.name, image: offer.image, seller: offer.seller,
    variants: [{ sku: offer.sku, price: offer.price, available: offer.available }],
  }));
  const prices = examples.map(({ variants }) => variants[0].price);
  const exampleAnswer: Answer = {
    example: true, sources: examples,
    text: examples.length
      ? "Các đèn bàn dưới đây có giá từ " + money(Math.min(...prices)) + " đến " + money(Math.max(...prices)) + ". Chọn nguồn để xem mã sản phẩm và tồn kho."
      : insufficient,
  };

  const [category, setCategory] = useState<Category>("lamp");
  const [question, setQuestion] = useState(exampleQuestion);
  const [answer, setAnswer] = useState<Answer>(exampleAnswer);
  const [pending, setPending] = useState(false);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !question.trim()) return;
    if (!live) {
      setAnswer(exampleAnswer);
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/assistant/qa", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, question }),
      });
      if (!response.ok) throw new Error("Catalogue request failed");
      const data: { answer: string; citations: Citation[] } = await response.json();
      setAnswer({ text: data.answer, sources: data.citations.map((item) => ({ ...item, id: item._id })) });
    } catch {
      setAnswer({ text: insufficient, sources: [] });
    } finally {
      setPending(false);
    }
  }

  return <DirGFrame dark={dark} catalogue>
    <div className="dir-g-shell">
      <div className="dir-g-page-title"><div>
        <h1>Hỏi về danh mục</h1><p>Tra giá, tồn kho và thông số theo từng nguồn sản phẩm.</p>
      </div></div>
      <div className="dir-g-catalogue-grid">
        <form className="dir-g-panel dir-g-question" onSubmit={ask}>
          <h2><Search /> Tra sản phẩm</h2>
          <label>Danh mục<select value={category} disabled={!live || pending}
            onChange={(event) => setCategory(event.target.value as Category)}>
            {categories.map((item) => <option key={item} value={item}>{labels[item][0]}</option>)}
          </select></label>
          <label>Câu hỏi<textarea value={question} onChange={(event) => setQuestion(event.target.value)}
            maxLength={400} rows={4} readOnly={!live} disabled={pending} required /></label>
          {live ? <button type="submit" className="dir-g-button" disabled={pending || !question.trim()}>
            {pending ? "Đang tra…" : "Tra danh mục"} <ArrowUpRight />
          </button> : <p className="dir-g-muted">Bạn đang xem câu trả lời mẫu. Đăng nhập bằng tài khoản người mua để đặt câu hỏi khi tính năng được bật.</p>}
        </form>
        <div className="dir-g-evidence" aria-busy={pending}>
          <section className="dir-g-panel dir-g-answer">
            <div className="dir-g-panel-head"><h2><Sparkles /> Câu trả lời</h2>{answer.example && <span>Bộ mẫu</span>}</div>
            <p role="status">{pending ? "Đang tra danh mục…" : answer.text}</p>
            {!pending && answer.sources.length > 0 && <details open>
              <summary>{answer.sources.length} nguồn sản phẩm</summary>
              <ul>{answer.sources.map((item, index) => <li key={item.id}>
                <a href={"#dir-g-source-" + index}>{item.name} · {item.variants[0]?.sku} <ArrowDownRight /></a>
              </li>)}</ul>
            </details>}
          </section>
          {!pending && answer.sources.length > 0 && <section aria-label="So sánh nguồn sản phẩm" className="dir-g-records">
            {answer.sources.map((item, index) => <article className="dir-g-panel" key={item.id}
              id={"dir-g-source-" + index} tabIndex={-1}>
              {item.image && <img src={item.image} alt="" />}
              <h2>{item.name}</h2><p className="dir-g-muted">Người bán {item.seller}</p>
              <ul>{item.variants.map((variant) => <li key={variant.sku}>
                <small>{variant.sku}</small><strong>{money(variant.price)}</strong>
                <small>{variant.available === null ? "Chưa rõ tồn kho" : variant.available ? "Còn " + variant.available : "Hết hàng"}</small>
              </li>)}</ul>
              {item.attributes && <details><summary>Thông số</summary>
                <dl>{Object.entries(item.attributes).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
              </details>}
            </article>)}
          </section>}
        </div>
      </div>
    </div>
  </DirGFrame>;
}
