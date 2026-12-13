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
  Layers,
  Check,
  Eye,
  EyeOff,
} from "lucide-react";
import { slots } from "./proto/fixture.json";
import { UserRound } from "lucide-react";
import Editor from "./editor";
import { labels as names, type Scene } from "../lib/model";
import { upload, signIn, signOut } from "./actions";
import type { Account } from "../lib/model";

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

export default function Workspace({
  account,
  latest,
}: {
  account: Account | null;
  latest: Scene | null;
}) {
  const [scene, setScene] = useState(latest);
  const [editing, setEditing] = useState(!!latest);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState(account);
  const login = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(false);
  const [lang, setLang] = useState(0);
  const [dark, setDark] = useState(false);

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
  const heading = t("Phối góc làm việc", "Desk builder");
  const hint = t(
    "Ghim món bạn thích, kéo ngân sách để đổi các món còn lại.",
    "Pin your favorites, then adjust the budget to swap the rest.",
  );
  const photo = (
    <div className={"photo" + (scene ? " uploaded" : "")}>
      {scene ? (
        <div className="source">
          <img
            src={"/photos/" + scene._id}
            alt={t("Ảnh bàn làm việc", "Desk photo")}
          />
          {labels &&
            scene.slots.map(({ category, box }, i) => (
              <button
                className="tag"
                key={i}
                style={{
                  left:
                    "clamp(20px," + (box[0] + box[2]) * 50 + "%,100% - 20px)",
                  top:
                    "clamp(20px," + (box[1] + box[3]) * 50 + "%,100% - 20px)",
                }}
                aria-label={t("Sửa ", "Edit ") + names[category][lang]}
                onClick={() => setEditing(true)}
              >
                {i + 1}
              </button>
            ))}
        </div>
      ) : (
        <img
          className="desk"
          src="/desk.webp"
          alt={t(
            "Bàn gỗ bên cửa sổ với đèn cam, kệ, tai nghe và bàn phím.",
            "Oak desk by a window with an orange lamp, riser, headphones and keyboard.",
          )}
        />
      )}
      <div className="photoTools">
        <span>
          <ScanLine size={16} />
          {scene
            ? scene.slots.length + t(" món", " items")
            : t("Ảnh mẫu · 4 món", "Example · 4 items")}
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
      {!scene &&
        labels &&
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
        initial={{ opacity: 0, x: 18, scale: 0.95 }}
        animate={{ opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }}
        transition={{ duration: 0.2 }}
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
      <div
        className={"app b live" + (dark ? " dark" : "")}
        lang={t("vi", "en")}
      >
        <header>
          <div className="nav">
            <div className="brand">
              <Layers strokeWidth={1.8} />
              zen
            </div>
            <nav>
              <input
                ref={picker}
                hidden
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={t("Ảnh bàn", "Desk photo")}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (file.size > 5000000) {
                    setFailed(true);
                    return;
                  }
                  setBusy(true);
                  setFailed(false);
                  const form = new FormData();
                  form.set("file", file);
                  try {
                    const result = await upload(form);
                    if (result) {
                      setScene(result);
                      setEditing(true);
                      setLabels(true);
                    } else setFailed(true);
                  } catch {
                    setFailed(true);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              <button
                disabled={busy}
                onClick={() =>
                  user ? picker.current?.click() : login.current?.showModal()
                }
              >
                <ScanLine />
                {busy ? t("Đang đọc…", "Reading…") : t("Tải ảnh", "Upload")}
              </button>
            </nav>
            <div className="tools">
              <button
                className="icon"
                aria-label={
                  user ? t("Tài khoản", "Account") : t("Đăng nhập", "Sign in")
                }
                onClick={() => login.current?.showModal()}
              >
                <UserRound />
              </button>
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
        <main className="studio">
          <div className="intro">
            <h1>{heading}</h1>
            <p aria-live="polite">
              {failed
                ? t(
                    "Không đọc được ảnh. Thử ảnh bàn JPG, PNG hoặc WebP dưới 5 MB.",
                    "Could not read photo. Try a desk JPG, PNG or WebP under 5 MB.",
                  )
                : scene
                  ? t(
                      "Kiểm tra nhãn trước khi phối.",
                      "Review the labels before matching.",
                    )
                  : hint}
            </p>
            {scene && (
              <button
                className="link"
                onClick={() => {
                  setScene(null);
                  setEditing(false);
                }}
              >
                {t("Xem ảnh mẫu", "Use example")}
              </button>
            )}
          </div>
          {photo}
          <section className="board">
            {scene && editing ? (
              <Editor
                key={scene._id}
                scene={scene}
                lang={lang}
                onSave={(s) => {
                  setScene(s);
                  setEditing(false);
                }}
              />
            ) : scene ? (
              <button className="buy" onClick={() => setEditing(true)}>
                {t("Đã lưu · Sửa nhãn", "Saved · Edit labels")}
              </button>
            ) : (
              <>
                <div className="boardTitle">
                  <h2>{t("Bộ sản phẩm", "Your set")}</h2>
                  <span>
                    <Pin size={14} />
                    {pins.filter(Boolean).length} {t("đã ghim", "pinned")}
                  </span>
                </div>
                <div className="products">{products}</div>
                {slider}
                {checkout}
              </>
            )}
          </section>
        </main>
        <dialog ref={login} aria-labelledby="account">
          <div className="split">
            <h2 id="account">
              {user ? t("Tài khoản", "Account") : t("Đăng nhập", "Sign in")}
            </h2>
            <button
              className="icon"
              aria-label={t("Đóng", "Close")}
              onClick={() => login.current?.close()}
            >
              <X />
            </button>
          </div>
          {user ? (
            <>
              <p>{user.email}</p>
              <button
                className="buy"
                onClick={async () => {
                  await signOut();
                  location.reload();
                }}
              >
                {t("Đăng xuất", "Sign out")}
              </button>
            </>
          ) : (
            <form
              action={async (data) => {
                const result = await signIn(data);
                setError(!result);
                if (result) {
                  setUser(result);
                  login.current?.close();
                }
              }}
            >
              <label>
                Email
                <input
                  type="email"
                  autoComplete="username"
                  name="email"
                  required
                  maxLength={254}
                />
              </label>
              <label>
                {t("Mật khẩu (10–128 ký tự)", "Password (10–128 characters)")}
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={10}
                  maxLength={128}
                  name="password"
                />
              </label>
              {error && (
                <p role="alert">
                  {t(
                    "Kiểm tra email, mật khẩu hoặc thử đăng nhập.",
                    "Check your email and password or try signing in.",
                  )}
                </p>
              )}
              <button className="buy" name="mode" value="login">
                {t("Đăng nhập", "Sign in")}
              </button>
              <button name="mode" value="register">
                {t("Tạo tài khoản", "Create account")}
              </button>
            </form>
          )}
        </dialog>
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
