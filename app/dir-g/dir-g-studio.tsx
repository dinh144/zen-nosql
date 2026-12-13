"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Popover } from "@base-ui/react/popover";
import { Slider } from "@base-ui/react/slider";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowUpRight, Check, ChevronUp, RotateCcw, ShoppingBag, X } from "lucide-react";
import { available, solve, totalPrice, type Offer, type SetSlot } from "../../lib/match";
import { swapOffer } from "../../lib/set-edits";
import { labels } from "../../lib/model";
import DirGFrame, { dirGMoney as money } from "./dir-g-frame";
import DirGCheckout from "./dir-g-checkout";

const startingBudget = 4_000_000;
const positions = [[15, 54], [49, 62], [85, 59], [48, 75]];
type Proposal = { previous: Offer[]; next: Offer[]; index: number; state: "pending" | "applied" | "expired" };

export default function DirGStudio({ dark, buyer, sample, ready }: {
  dark: boolean; buyer: boolean; sample: SetSlot[]; ready: boolean;
}) {
  const [budget, setBudget] = useState(startingBudget);
  const [items, setItems] = useState(() => solve(sample, [], startingBudget));
  const [active, setActive] = useState(0);
  const [preview, setPreview] = useState<"before" | "after">("after");
  const [proposal, setProposal] = useState<Proposal | null>(() => {
    for (let index = 0; index < items.length; index++) {
      const next = swapOffer(items, sample[index].offers, index, true, startingBudget);
      if (next) return { previous: items, next, index, state: "pending" };
    }
    return null;
  });
  const [checkout, setCheckout] = useState(false);
  const purchase = useRef<HTMLButtonElement>(null);
  const reducedMotion = useReducedMotion();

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

  function closeCheckout() {
    setCheckout(false);
    requestAnimationFrame(() => purchase.current?.focus());
  }

  return <DirGFrame dark={dark}>
    <Popover.Root>
      <section className="dir-g-scene" aria-label="Ảnh góc làm việc mẫu">
        <div className="dir-g-photo">
          <div className="dir-g-image-plane">
            <img src="/desk.webp" width="1536" height="1024"
              alt="Góc làm việc với đèn bàn, màn hình, tai nghe và bàn phím" fetchPriority="high" />
            {sample.map(({ category }, index) => {
              const [left, top] = positions[index];
              return <Popover.Trigger key={category} className="dir-g-marker" aria-label={(index + 1) + " " + labels[category][0]}
                data-selected={active === index} style={{ "--pin-x": left + "%", top: top + "%" } as CSSProperties}
                onClick={() => setActive(index)}><span>{index + 1}</span></Popover.Trigger>;
            })}
          </div>
        </div>
        <div className="dir-g-scene-copy">
          <h1>Phối góc<br />làm việc</h1>
          <a href="/">Phối từ ảnh của bạn <ArrowUpRight /></a>
        </div>
      </section>

      <section className="dir-g-dock" aria-labelledby="dir-g-set-title">
        <div className="dir-g-dock-top">
          <div className="dir-g-panel-head"><h2 id="dir-g-set-title">Bộ đang chọn</h2><span>{items.length} món</span></div>
          <div className="dir-g-budget">
            <span id="dir-g-budget-label">Ngân sách tối đa <strong>{money(budget)}</strong></span>
            <Slider.Root className="dir-g-slider-root" value={budget} min={1_000_000} max={5_000_000} step={50_000}
              onValueChange={(value) => { if (typeof value === "number") changeBudget(value); }}>
              <Slider.Control className="dir-g-slider">
                <Slider.Track className="dir-g-track"><Slider.Indicator /></Slider.Track>
                <Slider.Thumb aria-labelledby="dir-g-budget-label" aria-valuetext={money(budget)} />
              </Slider.Control>
            </Slider.Root>
          </div>
        </div>
        {items.length === 0 && <p className="dir-g-muted dir-g-empty">Chưa tìm được bộ còn đủ hàng.</p>}
        <ul className="dir-g-rail">
          {items.map((item, index) => <li key={sample[index].category}>
            <Popover.Trigger className="dir-g-item" data-selected={index === active} onClick={() => setActive(index)}>
              <img src={item.image} alt="" />
              <span><small>{labels[item.category][0]}</small><strong>{item.name}</strong><b>{money(item.price)}</b></span>
              <ChevronUp />
            </Popover.Trigger>
          </li>)}
        </ul>
      </section>

      <Popover.Portal>
        <Popover.Positioner className="dir-g-positioner" side="top" sideOffset={10} collisionPadding={14}>
          <Popover.Popup className="dir-g-inspector" data-theme={dark ? "dark" : "light"} lang="vi">
            <div className="dir-g-panel-head">
              <Popover.Title>So sánh {current ? labels[current.category][0].toLowerCase() : "phương án"}</Popover.Title>
              <Popover.Close className="dir-g-icon" aria-label="Đóng so sánh"><X /></Popover.Close>
            </div>
            {current && <div className="dir-g-current">
              <img src={current.image} alt="" />
              <div><small>Đang chọn</small><strong>{current.name}</strong><span>{money(current.price)}</span></div>
            </div>}
            {choices.length === 0 && <p className="dir-g-muted">Chưa có món thay thế.</p>}
            <div className="dir-g-offers">
              {current && choices.map((offer) => <Popover.Close className="dir-g-offer" key={offer.sku}
                aria-pressed={proposal?.state === "pending" && proposed?.sku === offer.sku}
                onClick={() => {
                  setPreview("after");
                  setProposal({ previous: items, next: items.map((item, index) => index === active ? offer : item), index: active, state: "pending" });
                }}>
                <img src={offer.image} alt="" />
                <span><strong>{offer.name}</strong>{money(offer.price)}</span>
                <small>{offer.price < current.price ? "−" : offer.price > current.price ? "+" : ""}{money(Math.abs(offer.price - current.price))}</small>
              </Popover.Close>)}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>

    {proposal && previous && proposed && <section className="dir-g-proposal" aria-labelledby="dir-g-proposal-title">
      <div className="dir-g-panel-head">
        <h2 id="dir-g-proposal-title">Đề xuất của zen</h2>
        <span role="status" className="dir-g-status" data-state={proposal.state}>
          {proposal.state === "pending" ? "Chờ duyệt" : proposal.state === "applied" ? "Đã áp dụng" : "Đã hết hiệu lực"}
        </span>
      </div>
      <div className="dir-g-compare">
        <div className="dir-g-compare-image">
          <AnimatePresence initial={false}>
            <motion.img key={(preview === "before" ? previous : proposed).sku}
              src={(preview === "before" ? previous : proposed).image} alt=""
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : .24 }} />
          </AnimatePresence>
        </div>
        <div className="dir-g-compare-info">
          <div className="dir-g-switch" role="group" aria-label="Xem phương án">
            <button type="button" aria-pressed={preview === "before"} onClick={() => setPreview("before")}>Trước</button>
            <button type="button" aria-pressed={preview === "after"} onClick={() => setPreview("after")}>Sau</button>
          </div>
          <div className="dir-g-diff" aria-live="polite">
            <small>{preview === "before" ? "Trước khi đổi" : "Phương án thay thế"}</small>
            <strong>{(preview === "before" ? previous : proposed).name}</strong>
            <span>{money((preview === "before" ? previous : proposed).price)}</span>
          </div>
        </div>
      </div>
      <div className="dir-g-proposal-actions">
        <span className="dir-g-delta">{delta < 0 ? "−" : delta > 0 ? "+" : ""}{money(Math.abs(delta))}
          <small>Tổng mới {money(proposedTotal)}</small>
        </span>
        {proposal.state !== "expired" && <button type="button" className="dir-g-button"
          disabled={proposal.state === "pending" && (proposedTotal > budget || !available(proposal.next))}
          onClick={() => {
            const applied = proposal.state === "applied";
            setItems(applied ? proposal.previous : proposal.next);
            setPreview(applied ? "before" : "after");
            setProposal({ ...proposal, state: applied ? "pending" : "applied" });
          }}>{proposal.state === "applied" ? <><RotateCcw /> Hoàn tác</> : <><Check /> Áp dụng</>}</button>}
      </div>
      {proposal.state === "pending" && proposedTotal > budget && <p className="dir-g-muted">Phương án vượt ngân sách.</p>}
      {proposal.state === "pending" && !available(proposal.next) && <p className="dir-g-muted">Không đủ hàng cho phương án này.</p>}
      {proposal.state === "expired" && <p className="dir-g-muted">Ngân sách đã thay đổi. Hãy chọn lại phương án.</p>}
    </section>}

    <section className="dir-g-purchase" aria-label="Tổng bộ sản phẩm">
      <div><small>{items.length} món · {fits ? (ready ? "Thanh toán thử" : "Giữ hàng") : "Vượt ngân sách hoặc hết hàng"}</small>
        <strong aria-live="polite">{money(total)}</strong></div>
      <button type="button" className="dir-g-button" disabled={!fits} ref={purchase} onClick={() => setCheckout(true)}>
        <ShoppingBag /> Xem giỏ hàng <ArrowRight />
      </button>
    </section>
    {checkout && <DirGCheckout buyer={buyer} items={items} total={total} ready={ready} dark={dark} close={closeCheckout} />}
  </DirGFrame>;
}
