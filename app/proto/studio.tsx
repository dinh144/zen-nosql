"use client";

import { useState, useRef } from "react";
import { Slider } from "@base-ui/react/slider";
import { motion, MotionConfig } from "motion/react";
import {
  Moon,
  Sun,
  Pin,
  ShoppingBag,
  X,
  ScanLine,
  ChartNoAxesCombined,
  Sparkles,
  Layers,
  Asterisk,
  Flower,
  Check,
  CalendarDays,
  Eye,
  EyeOff,
} from "lucide-react";
import { slots, week } from "./fixture.json";

type Direction = "a" | "b" | "c";
type Offer = (typeof slots)[number]["offers"][number];
const money = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(value) + " ₫";
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function match(budget: number, pins: (Offer | null)[]) {
  const items = slots.map(
    ({ offers }, i) => pins[i] ?? offers[offers.length - 1],
  );
  let left = budget - sum(items.map((item) => item.price));
  // Reserve every minimum first, then spend spare cash on the closest matches.
  for (const tier of [1, 0]) {
    slots.forEach(({ offers }, i) => {
      const extra = offers[tier].price - items[i].price;
      if (!pins[i] && extra <= left) {
        items[i] = offers[tier];
        left -= extra;
      }
    });
  }
  return items;
}

const arrivals = {
  a: { opacity: 0, y: 9 },
  b: { opacity: 0, x: 18, scale: 0.95 },
  c: { scale: 0.65, rotate: -12, opacity: 0 },
};

export default function Studio({ direction: d }: { direction: Direction }) {
  const [lang, setLang] = useState(0);
  const [dark, setDark] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [labels, setLabels] = useState(true);
  const [budget, setBudget] = useState(4000000);
  const [pins, setPins] = useState<(Offer | null)[]>([
    slots[0].offers[0],
    null,
    null,
    null,
  ]);
  const review = useRef<HTMLDialogElement>(null);
  const t = (vi: string, en: string) => (lang ? en : vi);
  const items = match(budget, pins);
  const total = sum(items.map((item) => item.price));
  const toggle = (index: number) =>
    setPins(
      pins.map((pin, i) => (index === i ? (pin ? null : items[i]) : pin)),
    );
  const pinText = (i: number) =>
    (pins[i] ? t("Bỏ ghim", "Unpin") : t("Ghim", "Pin")) +
    " " +
    slots[i].label[lang];
  const Brand = d === "a" ? Flower : d === "b" ? Layers : Asterisk;
  const studio = t("Góc của tôi", "My desk");
  const shop = t("Quản lý", "Overview");
  const heading =
    d === "a"
      ? t("Góc làm việc của bạn", "Your workspace")
      : d === "b"
        ? t("Phối góc làm việc", "Desk builder")
        : t("Góc xinh của mình", "My happy desk");
  const hint = t(
    "Ghim món bạn thích, kéo ngân sách để đổi các món còn lại.",
    "Pin your favorites, then adjust the budget to swap the rest.",
  );
  const photo = (
    <div className="photo">
      <img
        className="desk"
        src="/desk.webp"
        alt={t(
          "Bàn gỗ bên cửa sổ với đèn cam, kệ, tai nghe và bàn phím.",
          "Oak desk by a window with an orange lamp, riser, headphones and keyboard.",
        )}
      />
      <div className="photoTools">
        <span>
          <ScanLine size={16} />
          {t("AI nhận diện 4 món", "AI found 4 items")}
        </span>
        <button
          className="icon"
          aria-label={
            labels ? t("Ẩn nhãn", "Hide labels") : t("Hiện nhãn", "Show labels")
          }
          onClick={() => setLabels(!labels)}
        >
          {labels ? <Eye size={18} /> : <EyeOff size={18} />}
        </button>
      </div>
      {labels &&
        slots.map((slot, i) => (
          <button
            key={i}
            className={"tag tag" + i}
            aria-label={pinText(i)}
            aria-pressed={!!pins[i]}
            onClick={() => toggle(i)}
          >
            <Pin size={14} fill={pins[i] ? "currentColor" : "none"} />
            {slot.label[lang]}
            <i />
          </button>
        ))}
    </div>
  );
  const slider = (
    <Slider.Root
      className="budget"
      min={1000000}
      max={5000000}
      step={50000}
      value={budget}
      onValueChange={setBudget}
      locale="vi-VN"
    >
      <div className="split">
        <Slider.Label>{t("Ngân sách", "Budget")}</Slider.Label>
        <strong>{money(budget)}</strong>
      </div>
      <Slider.Control className="control">
        <Slider.Track className="track">
          <Slider.Indicator className="fill" />
          <Slider.Thumb className="thumb" aria-valuetext={money(budget)} />
        </Slider.Track>
      </Slider.Control>
      <div className="split limits">
        <span>{money(1000000)}</span>
        <span>{money(5000000)}</span>
      </div>
    </Slider.Root>
  );
  const products = items.map((item, i) => (
    <div key={i} className={"product product" + i} data-pinned={!!pins[i]}>
      <motion.div
        className="offer"
        key={item.id}
        initial={arrivals[d]}
        animate={{ opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }}
        transition={
          d === "c"
            ? { type: "spring", stiffness: 330, damping: 16 }
            : { duration: d === "a" ? 0.32 : 0.2 }
        }
      >
        <img src={"/item-" + item.id + ".webp"} alt="" />
        <div className="name">
          {slots[i].label[lang]} {item.name}
          <small>{item.detail[lang]}</small>
        </div>
        <b>{money(item.price)}</b>
      </motion.div>
      <button
        className="icon pin"
        aria-pressed={!!pins[i]}
        aria-label={pinText(i)}
        onClick={() => toggle(i)}
      >
        <Pin size={17} fill={pins[i] ? "currentColor" : "none"} />
      </button>
    </div>
  ));
  const checkout = (
    <div className="checkout">
      <div className="total" aria-live="polite">
        <span>{t("Tổng cộng", "Set total")}</span>
        <strong>{money(total)}</strong>
      </div>
      <button
        className="buy"
        disabled={total > budget}
        onClick={() => review.current?.showModal()}
      >
        {total > budget ? (
          t("Thiếu ", "Short by ") + money(total - budget)
        ) : (
          <>
            <ShoppingBag size={19} />
            {t("Mua cả bộ", "Buy the set")}
          </>
        )}
      </button>
    </div>
  );
  return (
    <MotionConfig reducedMotion="user">
      <div className={"app " + d + (dark ? " dark" : "")} lang={t("vi", "en")}>
        <header>
          <div className="nav">
            <div className="brand">
              <Brand strokeWidth={d === "c" ? 3 : 1.8} />
              Góc
            </div>
            <nav>
              {[studio, shop].map((label, i) => (
                <button
                  key={i}
                  aria-pressed={admin === !!i}
                  onClick={() => setAdmin(!!i)}
                >
                  {i ? <ChartNoAxesCombined /> : <ScanLine />}
                  {label}
                </button>
              ))}
            </nav>
            <div className="tools">
              <button onClick={() => setLang(1 - lang)}>{t("EN", "VI")}</button>
              <button
                className="icon theme"
                aria-label={
                  dark
                    ? t("Chế độ sáng", "Light theme")
                    : t("Chế độ tối", "Dark theme")
                }
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
            </div>
          </div>
        </header>
        {admin ? (
          <Overview lang={lang} direction={d} />
        ) : (
          <main className="studio">
            <div className="intro">
              <h1>{heading}</h1>
              <p>{hint}</p>
            </div>
            {photo}
            {d === "c" ? (
              <>
                {products}
                <div className="dock">
                  {slider}
                  {checkout}
                </div>
              </>
            ) : (
              <>
                {d === "a" && slider}
                <section className="board">
                  <div className="boardTitle">
                    <h2>{t("Bộ sản phẩm", "Your set")}</h2>
                    <span>
                      <Pin size={14} />
                      {pins.filter(Boolean).length} {t("đã ghim", "pinned")}
                    </span>
                  </div>
                  <div className="products">{products}</div>
                  {d === "b" && slider}
                  {checkout}
                </section>
              </>
            )}
          </main>
        )}
        <dialog ref={review} aria-labelledby="reviewTitle">
          <div className="split">
            <h2 id="reviewTitle">{t("Bộ sản phẩm", "Your set")}</h2>
            <button
              className="icon"
              aria-label={t("Đóng", "Close")}
              onClick={() => review.current?.close()}
            >
              <X />
            </button>
          </div>
          {items.map((item, i) => (
            <div className="split line" key={i}>
              <img src={"/item-" + item.id + ".webp"} alt="" />
              <span>
                {slots[i].label[lang]} {item.name}
              </span>
              <b>{money(item.price)}</b>
            </div>
          ))}
          <div className="split line">
            <strong>{t("Tổng cộng", "Set total")}</strong>
            <strong>{money(total)}</strong>
          </div>
          <p>
            {t(
              "Bản dùng thử không tạo đơn hàng hay thu tiền.",
              "This demo creates no order or charge.",
            )}
          </p>
          <button className="buy" onClick={() => review.current?.close()}>
            <Check size={18} />
            {t("Quay lại", "Back to desk")}
          </button>
        </dialog>
      </div>
    </MotionConfig>
  );
}

function Overview({
  lang,
  direction: d,
}: {
  lang: number;
  direction: Direction;
}) {
  const t = (vi: string, en: string) => (lang ? en : vi);
  const { orders, units, usage, days } = week;
  const cost = sum(usage.map((entry) => entry.cost));
  const points = orders
    .map((n, i) => [20 + i * 100, 200 - n * 4].join(","))
    .join(" ");
  return (
    <main className="overview">
      <div className="reportHead">
        <h1>{t("Tổng quan cửa hàng", "Shop overview")}</h1>
        <span>
          <CalendarDays size={17} />
          {t("07 – 13 tháng 12, 2026", "7 – 13 December 2026")}
        </span>
      </div>
      <section className="orders">
        <h2>{t("Đơn hàng theo ngày", "Daily orders")}</h2>
        <div className="metric">
          {sum(orders)} <small>{t("đơn hàng", "orders")}</small>
        </div>
        <div className="chart">
          {d === "a" && (
            <svg
              viewBox="0 0 640 200"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="wash" x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".3" />
                  <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
                </linearGradient>
              </defs>
              <polygon
                points={"20,200 " + points + " 620,200"}
                fill="url(#wash)"
              />
              <polyline
                points={points}
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
              />
            </svg>
          )}
          {orders.map((count, i) => (
            <div className="day" key={i} style={{ height: count * 2 + "%" }}>
              <b>{count}</b>
              <span>{days[i]}/12</span>
            </div>
          ))}
        </div>
      </section>
      <section className="ranking">
        <h2>{t("Sản phẩm bán chạy", "Best sellers")}</h2>
        {slots.map(({ offers, label }, i) => (
          <div className="rank" key={i}>
            <span>0{i + 1}</span>
            <img src={"/item-" + offers[0].id + ".webp"} alt="" />
            <div>
              {label[lang]} {offers[0].name}
              <small>{money(offers[0].price)}</small>
            </div>
            <b>
              {units[i]} <small>{t("đã bán", "sold")}</small>
            </b>
          </div>
        ))}
      </section>
      <section className="usage">
        <div>
          <h2>
            <Sparkles size={20} /> {t("Chi phí AI", "AI spend")}
          </h2>
          <div className="metric">{money(cost)}</div>
        </div>
        <div className="breakdown">
          <div className="meter">
            {usage.map((entry) => (
              <span
                key={entry.name[0]}
                style={{ width: (entry.cost / cost) * 100 + "%" }}
              />
            ))}
          </div>
          {usage.map((entry) => (
            <div className="line" key={entry.name[0]}>
              <span>{entry.name[lang]}</span>
              <small>
                {entry.count} {t("lượt", "calls")}
              </small>
              <b>{money(entry.cost)}</b>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
