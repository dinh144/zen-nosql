"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, Check, Pin, Search } from "lucide-react";
import fixture from "../proto/fixture.json";
import { ZenMark } from "../zen-mark";

const money = (amount: number) => new Intl.NumberFormat("vi-VN").format(amount) + " ₫";
const slots = fixture.slots;
const photos = [[21, 41], [55, 48], [79, 62], [51, 79]];
const sellers = ["Xưởng Nắng", "Gỗ Mộc", "Phòng Nghe", "Gõ Nhẹ"];
type Offer = (typeof slots)[number]["offers"][number];
export type BudgetControl = (props: { value: number; change: (value: number) => void }) => ReactNode;

export function DesignLab({ direction, dark, catalogue, Budget }: {
  direction: "a" | "c";
  dark: boolean;
  catalogue: boolean;
  Budget: BudgetControl;
}) {
  const route = "/dir-" + direction;
  const view = (catalog: boolean, darkMode = dark) =>
    route + (catalog || darkMode ? "?" + [catalog && "view=catalogue", darkMode && "theme=dark"].filter(Boolean).join("&") : "");
  const [budget, changeBudget] = useState(4000000);
  const [indexes, setIndexes] = useState([0, 0, 0, 0]);
  const [pins, setPins] = useState([true, false, false, false]);
  const [active, setActive] = useState(1);
  const [proposed, setProposed] = useState(false);
  const [previous, setPrevious] = useState<number[] | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const items = slots.map((slot, index) => slot.offers[indexes[index]]);
  const total = items.reduce((sum, offer) => sum + offer.price, 0);
  const replacement = slots[active].offers[(indexes[active] + 1) % slots[active].offers.length];
  const options = slots.flatMap((slot, index) => slot.offers.map((offer) => ({
    offer, category: slot.label[0], seller: sellers[index], id: offer.id,
  })));
  const results = query ? options.filter(({ offer, category, seller }) =>
    [offer.name, ...offer.detail, category, seller].some((value) => value.toLocaleLowerCase("vi").includes(query)),
  ) : options.filter(({ id }) => id < 4);
  const image = (offer: Offer) => "/item-" + offer.id + ".webp";
  function apply() {
    setPrevious(indexes);
    setIndexes(indexes.map((value, index) => index === active ? (value + 1) % slots[index].offers.length : value));
    setProposed(false);
    setStatus("Đã áp dụng thay đổi.");
  }

  return (
    <div className={"directions-lab dir-" + direction} data-theme={dark ? "dark" : "light"}>
      <header className="directions-header">
        <Link href={view(false)} className="directions-logo"><ZenMark />zen</Link>
        <nav aria-label="Không gian làm việc">
          <Link href={view(false)} aria-current={!catalogue ? "page" : undefined}>Studio</Link>
          <Link href={view(true)} aria-current={catalogue ? "page" : undefined}>Danh mục</Link>
        </nav>
        <Link className="directions-theme" href={view(catalogue, !dark)}>{dark ? "Sáng" : "Tối"}</Link>
      </header>
      <main>
        <div className="directions-intro">
          <p>{catalogue ? "Danh mục zen" : "Xem trước giao diện zen"}</p>
          <h1>{catalogue ? "Tìm món hợp với góc của bạn" : "Phối góc làm việc"}</h1>
          <span>{catalogue ? "So sánh giá, màu và cửa hàng." : "Giữ món bạn thích, rồi thử một cách phối khác."}</span>
        </div>
        {catalogue ? (
          <section aria-label="Sản phẩm" className="directions-catalogue">
            <form onSubmit={event => { event.preventDefault(); setQuery(search.trim().toLocaleLowerCase("vi")); }}>
              <label htmlFor="lab-catalogue-search">Tìm sản phẩm</label>
              <input id="lab-catalogue-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tên, màu hoặc cửa hàng" />
              <button className="directions-primary"><Search size={17} />Tìm</button>
            </form>
            <div className="directions-list">
              {results.map(({ offer, category, seller, id }) => (
                <article key={id}>
                  <img src={image(offer)} alt="" />
                  <div><span>{category} · {offer.detail[0]}</span><h2>{offer.name}</h2><p>{seller} · G{id}</p></div>
                  <strong>{money(offer.price)}</strong>
                </article>
              ))}
              {!results.length && <p role="status">Không tìm thấy sản phẩm.</p>}
            </div>
          </section>
        ) : (
          <div className="directions-studio">
            <figure className="directions-scene">
              <img src="/desk.webp" alt="Bàn làm việc có đèn, kệ màn hình, tai nghe và bàn phím" />
              <figcaption>Ảnh tham chiếu</figcaption>
              {slots.map(({ label }, i) => (
                <button key={label[0]} style={{ left: photos[i][0] + "%", top: photos[i][1] + "%" }}
                  aria-label={label[0]} aria-pressed={i === active}
                  onClick={() => { setActive(i); setProposed(false); }}>{i + 1}<span>{label[0]}</span>
                </button>
              ))}
            </figure>
            <section className="directions-board" aria-label="Bộ sản phẩm">
              <div className="directions-board-head"><h2>Bộ sản phẩm</h2><span>{pins.filter(Boolean).length} đã ghim</span></div>
              <div className="directions-items">
                {items.map((offer, index) => (
                  <article key={slots[index].label[0]} data-active={index === active}>
                    <button className="directions-item" aria-pressed={index === active}
                      onClick={() => { setActive(index); setProposed(false); }}>
                      <img src={image(offer)} alt="" />
                      <span><small>{slots[index].label[0]}</small><strong>{offer.name}</strong></span>
                      <b>{money(offer.price)}</b>
                    </button>
                    <button className="directions-pin" aria-label={"Ghim " + slots[index].label[0]} aria-pressed={pins[index]}
                      onClick={() => { setPins(pins.map((p, i) => i === index ? !p : p)); setProposed(false); }}>
                      <Pin size={16} fill={pins[index] ? "currentColor" : "none"} />
                    </button>
                  </article>
                ))}
              </div>
              <div className="directions-budget">
                <Budget value={budget} change={changeBudget} />
                <div><span>{budget >= total ? "Còn " + money(budget - total) : "Vượt " + money(total - budget)}</span><strong>{money(total)}</strong></div>
              </div>
              <section className="directions-assistant" aria-label="Gợi ý của Zen">
                <div className="directions-assistant-head"><ZenMark state={proposed ? "hop" : previous ? "success" : "idle"} /><div><h2>Gợi ý của Zen</h2><p>{pins[active] ? "Món này đang được ghim." : "Thử một lựa chọn cho " + slots[active].label[0].toLocaleLowerCase("vi") + "."}</p></div></div>
                {proposed ? (
                  <>
                    <div className="directions-compare"><span>{items[active].name} · {money(items[active].price)}</span><ArrowLeftRight size={16} /><strong>{replacement.name} · {money(replacement.price)}</strong></div>
                    <button className="directions-primary" onClick={apply}><Check size={17} />Áp dụng thay đổi</button>
                    <button onClick={() => setProposed(false)}>Bỏ đề xuất</button>
                  </>
                ) : (
                  <>
                    <button className="directions-primary" disabled={pins[active]} onClick={() => setProposed(true)}>Xem món thay thế <ArrowDownRight size={16} /></button>
                    {previous && <button onClick={() => { setIndexes(previous); setPrevious(null); setStatus("Đã hoàn tác."); }}>Hoàn tác</button>}
                  </>
                )}
                <p className="directions-status" role="status">{status}</p>
              </section>
              <Link className="directions-catalogue-link" href={view(true)}>Xem danh mục <ArrowUpRight size={16} /></Link>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
