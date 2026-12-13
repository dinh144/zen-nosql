"use client";

import { useState } from "react";
import { Slider } from "@base-ui/react/slider";
import { ArrowRight, Check, ChevronRight, RotateCcw, ShoppingBag, Sparkles } from "lucide-react";
import { available, solve, totalPrice, type Offer, type SetSlot } from "../../lib/match";
import { swapOffer } from "../../lib/set-edits";
import { labels } from "../../lib/model";
import DirBFrame, { dirBMoney as money } from "./dir-b-frame";
import DirBCheckout from "./dir-b-checkout";

const startingBudget = 4_000_000;
const positions = [[23, 31], [55, 50], [76, 49], [53, 74]];
type Proposal = { previous: Offer[]; next: Offer[]; index: number; state: "pending" | "applied" | "expired" };

export default function DirBStudio({ dark, buyer, sample, ready }: {
  dark: boolean; buyer: boolean; sample: SetSlot[]; ready: boolean;
}) {
  const [budget, setBudget] = useState(startingBudget);
  const [items, setItems] = useState(() => solve(sample, [], startingBudget));
  const [active, setActive] = useState(0);
  const [proposal, setProposal] = useState<Proposal | null>(() => {
    for (let index = 0; index < items.length; index++) {
      const next = swapOffer(items, sample[index].offers, index, true, startingBudget);
      if (next) return { previous: items, next, index, state: "pending" };
    }
    return null;
  });
  const [checkout, setCheckout] = useState(false);

  const total = totalPrice(items);
  const current = items[active];
  const choices = current ? sample[active].offers.filter((offer) => offer.sku !== current.sku) : [];
  const proposed = proposal?.next[proposal.index];
  const previous = proposal?.previous[proposal.index];
  const proposedTotal = proposal ? totalPrice(proposal.next) : 0;
  const delta = proposal ? proposedTotal - totalPrice(proposal.previous) : 0;
  const fits = items.length > 0 && total <= budget;

  function changeBudget(value: number) {
    setBudget(value);
    setItems(solve(sample, [], value));
    setProposal((old) => old ? { ...old, state: "expired" } : null);
  }

  return <DirBFrame dark={dark}>
    <div className="dir-b-shell">
      <div className="dir-b-page-title">
        <div><h1>Phối góc làm việc</h1><p>So sánh từng món và giữ cả bộ trong ngân sách.</p></div>
        <a className="dir-b-text-link" href="/">Phối từ ảnh của bạn <ArrowRight /></a>
      </div>
      <div className="dir-b-studio-grid">
        <section className="dir-b-scene-column" aria-label="Ảnh góc làm việc mẫu">
          <div className="dir-b-scene">
            <img src="/desk.webp" alt="Góc làm việc với đèn bàn, màn hình, tai nghe và bàn phím" fetchPriority="high" />
            {sample.map(({ category }, index) => {
              const [left, top] = positions[index];
              return <button type="button" key={category} aria-label={labels[category][0]}
                aria-pressed={active === index} className="dir-b-marker" style={{ left: left + "%", top: top + "%" }}
                onClick={() => setActive(index)}>{index + 1}</button>;
            })}
            <span className="dir-b-photo-label">Góc làm việc mẫu</span>
          </div>
          <div className="dir-b-budget">
            <div><span id="dir-b-budget-label">Ngân sách tối đa</span><strong>{money(budget)}</strong></div>
            <Slider.Root value={budget} min={1_000_000} max={5_000_000} step={50_000}
              onValueChange={(value) => { if (typeof value === "number") changeBudget(value); }}>
              <Slider.Control className="dir-b-slider">
                <Slider.Track><Slider.Indicator /></Slider.Track>
                <Slider.Thumb aria-labelledby="dir-b-budget-label" aria-valuetext={money(budget)} />
              </Slider.Control>
            </Slider.Root>
            <div className="dir-b-budget-scale"><span>{money(1_000_000)}</span><span>{money(5_000_000)}</span></div>
          </div>
        </section>
        <div className="dir-b-review">
          <section className="dir-b-panel dir-b-set" aria-labelledby="dir-b-set-title">
            <div className="dir-b-panel-head"><h2 id="dir-b-set-title">Bộ đang chọn</h2><span>{items.length} món</span></div>
            {items.length === 0 && <p className="dir-b-muted">Chưa tìm được bộ còn đủ hàng.</p>}
            <ul>
              {items.map((item, index) => <li key={sample[index].category}>
                <button type="button" className="dir-b-item" aria-pressed={index === active} onClick={() => setActive(index)}>
                  <img src={item.image} alt="" />
                  <span><small>{labels[item.category][0]}</small><strong>{item.name}</strong></span>
                  <b>{money(item.price)}</b><ChevronRight />
                </button>
              </li>)}
            </ul>
          </section>
          {proposal && previous && proposed && <section className="dir-b-panel dir-b-proposal" aria-label="Đề xuất của zen">
            <div className="dir-b-panel-head"><h2><Sparkles /> Đề xuất của zen</h2>
              <span role="status" className="dir-b-status" data-state={proposal.state}>
                {proposal.state === "pending" ? "Chờ duyệt" : proposal.state === "applied" ? "Đã áp dụng" : "Đã hết hiệu lực"}
              </span>
            </div>
            <div className="dir-b-diff">
              <div><small>Trước khi đổi</small><strong>{previous.name}</strong><span>{money(previous.price)}</span></div>
              <ArrowRight />
              <div><small>Phương án thay thế</small><strong>{proposed.name}</strong><span>{money(proposed.price)}</span></div>
            </div>
            <div className="dir-b-proposal-actions">
              <span className="dir-b-delta">{delta < 0 ? "−" : delta > 0 ? "+" : ""}{money(Math.abs(delta))}
                <small> Tổng mới {money(proposedTotal)}</small>
              </span>
              {proposal.state === "pending" && <button className="dir-b-button" type="button"
                disabled={proposedTotal > budget || !available(proposal.next)}
                onClick={() => { setItems(proposal.next); setProposal({ ...proposal, state: "applied" }); }}><Check /> Áp dụng</button>}
              {proposal.state === "applied" && <button className="dir-b-button dir-b-secondary" type="button"
                onClick={() => { setItems(proposal.previous); setProposal({ ...proposal, state: "pending" }); }}><RotateCcw /> Hoàn tác</button>}
            </div>
            {proposal.state === "pending" && proposedTotal > budget && <p className="dir-b-muted">Phương án vượt ngân sách.</p>}
            {proposal.state === "pending" && !available(proposal.next) && <p className="dir-b-muted">Không đủ hàng cho phương án này.</p>}
            {proposal.state === "expired" && <p className="dir-b-muted">Ngân sách đã thay đổi. Hãy chọn lại phương án.</p>}
          </section>}

          <section className="dir-b-alternatives" aria-labelledby="dir-b-options-title">
            <div className="dir-b-panel-head"><h2 id="dir-b-options-title">So sánh {current ? labels[current.category][0].toLowerCase() : "phương án"}</h2><span>{choices.length} lựa chọn</span></div>
            {choices.length === 0 && <p className="dir-b-muted">Chưa có món thay thế.</p>}
            <div className="dir-b-offers">
              {current && choices.map((offer) => <button className="dir-b-offer" type="button" key={offer.sku}
                aria-pressed={proposal?.state === "pending" && proposed?.sku === offer.sku}
                onClick={() => setProposal({ previous: items, next: items.map((item, index) => index === active ? offer : item), index: active, state: "pending" })}>
                <img src={offer.image} alt="" /><strong>{offer.name}</strong>
                <span>{money(offer.price)}</span>
                <small>{offer.price < current.price ? "−" : offer.price > current.price ? "+" : ""}{money(Math.abs(offer.price - current.price))}</small>
              </button>)}
            </div>
          </section>
        </div>
      </div>
    </div>
    <section className="dir-b-purchase" aria-label="Tổng bộ sản phẩm"><div>
      <div><small>{items.length} món · {fits ? (ready ? "Thanh toán thử" : "Giữ hàng") : "Vượt ngân sách hoặc hết hàng"}</small>
        <strong aria-live="polite">{money(total)}</strong></div>
      <button type="button" className="dir-b-button" disabled={!fits} onClick={() => setCheckout(true)}>
        <ShoppingBag /> Xem giỏ hàng <ArrowRight />
      </button>
    </div></section>
    {checkout && <DirBCheckout buyer={buyer} items={items} total={total} ready={ready} dark={dark} close={() => setCheckout(false)} />}
  </DirBFrame>;
}
