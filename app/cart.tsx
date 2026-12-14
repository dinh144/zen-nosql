"use client";
import { useState, useTransition, useEffect } from "react";
import { X } from "lucide-react";
import { ZenMark, type ZenState } from "./zen-mark";
import { add, confirm, release, historyForBuyer } from "./actions";
import { labels, type Cart, type Variant, type Order } from "../lib/model";
import { totalPrice } from "../lib/match";
import { holdDuration } from "../lib/hold-duration";
const money = (n: number) => n.toLocaleString("vi-VN") + " ₫";
export const stateNames = {
  held: ["Đã giữ hàng", "Reserved"],
  cancelled: ["Đã hủy", "Cancelled"],
  expired: ["Đã hết hạn giữ hàng", "Reservation expired"],
  paid: ["Đã thanh toán", "Paid"],
  shipped: ["Đã giao", "Shipped"],
};
export default function Bag({
  lang,
  items,
  currentTotal,
  canAdd,
  addSet,
  ready,
  close,
  onPose,
  onPending,
}: {
  lang: number;
  items: Variant[] | null;
  currentTotal: number;
  canAdd: boolean;
  addSet: () => void;
  ready: boolean;
  close: () => void;
  onPose: (state: ZenState, duration?: number) => void;
  onPending: (pending: boolean) => void;
}) {
  const t = (vi: string, en: string) => (lang ? en : vi);
  const [data, setData] = useState<Cart | Order | null>(null);
  const [history, setHistory] = useState<Order[]>([]);
  const [pending, run] = useTransition();
  const [error, setError] = useState(false);
  useEffect(() => {
    onPending(pending);
    return () => onPending(false);
  }, [pending, onPending]);
  useEffect(() => {
    run(async () => {
      try {
        if (items) {
          const c = await add(items);
          setData(c);
          setError(!c);
        } else {
          const h = await historyForBuyer();
          setData(h?.cart ?? null);
          setHistory(h?.orders ?? []);
          setError(!h);
        }
      } catch {
        setError(true);
      }
    });
  }, [items]);
  function checkout(id: string) {
    run(async () => {
      try {
        const result = await confirm(id);
        if (result?.url) {
          location.assign(result.url);
          return;
        }
        setError(!result || (ready && result.order.state === "held"));
        if (result) {
          setData(result.order);
          if (result.order.state === "paid") onPose("success", 900);
          setHistory([]);
        }
      } catch {
        setError(true);
      }
    });
  }
  function paymentButton(id: string) {
    return <>
      <button className="buy" disabled={pending} onClick={() => checkout(id)}>
        {t("Thanh toán thử", "Test checkout")}
      </button>
      <p className="studio-g-payment-note">{t("Không thu tiền thật", "No real payment")}</p>
    </>;
  }
  return (
    <dialog
      aria-labelledby="bagTitle"
      className={data && "state" in data ? "order-dialog" : "cart-dialog"}
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onClose={close}
    >
      <div className="split">
        <h2 id="bagTitle">
          {(!data || !("state" in data) || data.state !== "held") && (
            <ZenMark state={data && "state" in data && data.state === "paid" ? "success" : "idle"} />
          )}
          {data && "state" in data
            ? stateNames[data.state][lang]
            : t("Giỏ hàng", "Cart")}
        </h2>
        <button
          className="icon"
          aria-label={t("Đóng", "Close")}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {data && "state" in data && data.state === "held" && (
        <div className="order-banner">
          <ZenMark state="success" />
          <div>
            <strong>{t("Bộ sản phẩm đã sẵn sàng", "Your set is reserved")}</strong>
            <p>{t("Chúng tôi giữ riêng các món đã chọn trong 45 phút.", "We hold your selected items for 45 minutes.")}</p>
          </div>
        </div>
      )}
      {data && "revision" in data && !ready && (
        <p>{t("Giữ nguyên giá và tồn kho trong 45 phút. Chưa thu tiền.", "Hold these items and prices for 45 minutes. No payment taken.")}</p>
      )}
      {data && (
        <>
          {"state" in data && (
            <p>
              {t("Mã đơn", "Order")} · {data._id.slice(0, 8)}
              {data.state === "held" && (" · " + t("Giữ đến", "Held until") + " " +
                new Date(new Date(data.created).getTime() + holdDuration).toLocaleTimeString(lang ? "en-GB" : "vi-VN", {hour:"2-digit", minute:"2-digit", timeZone:"Asia/Ho_Chi_Minh"}) + " ICT")}
            </p>
          )}
          {data.lines.map((l) => (
            <div className="split line" key={l.sku}>
              <img src={l.image} alt="" />
              <span>
                {labels[l.category][lang]} {l.name}
                <small>
                  {l.sku} × {l.qty}
                </small>
              </span>
              <b>{money(l.price * l.qty)}</b>
            </div>
          ))}
          <div className="split line">
            <strong>{t("Tổng cộng", "Total")}</strong>
            <strong>{money(totalPrice(data.lines))}</strong>
          </div>
          {"revision" in data ? (ready ? paymentButton(data.revision) : (
            <button
              className="buy"
              disabled={pending}
              onClick={() => checkout(data.revision)}
            >
              {t("Đặt giữ hàng", "Reserve set")}
            </button>
          )) : (
            data.state === "held" &&
            (ready ? paymentButton(data._id) : (
              <>
                <p>
                  {t(
                    "Chưa thu tiền. Đơn giữ hàng tự hết hạn sau 45 phút.",
                    "No payment taken. Reservations expire after 45 minutes.",
                  )}
                </p>
                <button className="buy" onClick={close}>{t("Tiếp tục phối", "Continue building")}</button>
                <button
                  className="link"
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      const order = await release(data._id);
                      if (order) setData(order);
                      else setError(true);
                    })
                  }
                >
                  {t("Hủy đơn", "Cancel order")}
                </button>
              </>
            ))
          )}
        </>
      )}
      {pending && <p className="zen-status" role="status"><ZenMark state="loading" />{t("Đang kiểm tra…", "Checking…")}</p>}
      {error && (
        <p className="zen-status" role="alert">
          <ZenMark state="error" />
          {t(
            "Không thể hoàn tất. Kiểm tra đơn và tải lại để cập nhật giá hoặc tồn kho.",
            "Could not complete. Check orders and reload for current stock and prices.",
          )}
        </p>
      )}
      {!data && !pending && !error && (
        <div className="cart-empty">
          <ZenMark state="empty" />
          <p className="zen-status">{t("Giỏ hàng trống", "Cart empty")}</p>
          {canAdd ? <>
            <p>{t("Tổng bộ đang phối", "Current set total")} · <strong>{money(currentTotal)}</strong></p>
            <button className="buy" onClick={addSet}>{t("Thêm cả bộ vào giỏ", "Add set to cart")}</button>
          </> : <>
            <p>{t("Phối các món theo ngân sách rồi thêm cả bộ vào giỏ.", "Build a set within your budget, then add it here.")}</p>
            <button className="buy" onClick={close}>{t("Tiếp tục phối", "Continue building")}</button>
          </>}
        </div>
      )}
      {history.length > 0 && (
        <>
          <h3>{t("Đơn gần đây", "Recent orders")}</h3>
          {history.map((o) => (
            <button
              key={o._id}
              className="split line"
              onClick={() => {
                setData(o);
                setHistory([]);
              }}
            >
              {o._id.slice(0, 8)} · {stateNames[o.state][lang]}{" "}
              <b>{money(o.total)}</b>
            </button>
          ))}
        </>
      )}
    </dialog>
  );
}
