"use client";
import { Button } from "../components/ui/button";
import { useState, useTransition, useEffect } from "react";
import { Dialog, StudioDialogContent, DialogTitle, DialogClose } from "@/components/ui/dialog";
import { X } from "lucide-react";
import { ZenMark, type ZenState } from "./zen-mark";
import { add, confirm, release, historyForBuyer } from "./actions";
import { labels, type Cart, type Variant, type Order } from "../lib/model";
import { totalPrice } from "../lib/match";
import { checkoutMode, holdDuration } from "../lib/hold-duration";
import { formatCount, priceFormatter } from "./catalogue/display";
import { BuyerLink as Link } from "@/app/route-loading";
import { holdNotice, localTime, orderPaid, stateNames, stripeNotice, stripeWait, stripeReopen } from "./order-states";
export { stateNames };
export default function Bag({
  container,
  lang,
  dark,
  items,
  currentTotal,
  currentCount,
  canAdd,
  addSet,
  ready,
  close,
  onPose,
  onPending,
}: {
  container: React.RefObject<HTMLDivElement | null>;
  lang: number;
  dark?: boolean;
  items: Variant[] | null;
  currentTotal: number;
  currentCount: number;
  canAdd: boolean;
  addSet: () => void;
  ready: boolean;
  close: () => void;
  onPose: (state: ZenState, duration?: number) => void;
  onPending: (pending: boolean) => void;
}) {
  const t = (vi: string, en: string) => (lang ? en : vi);
  const money = priceFormatter(!!lang);
  const query = { lang: t("vi", "en"), theme: dark ? "dark" : "light" };
  const [data, setData] = useState<Pick<Cart, "revision" | "lines"> | Order | null>(null);
  const [history, setHistory] = useState<Order[]>([]);
  const [estimate, setEstimate] = useState<Date | null>(null);
  useEffect(() => {
    if (!ready || !data) return;
    const refresh = () => setEstimate(new Date(Date.now() + holdDuration));
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [ready, data]);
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
        const result = await confirm(id, query);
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
    const mode = data && "state" in data ? checkoutMode(data.created, !!data.stripeSession) : "create";
    if (mode === "wait") return <p className="studio-g-payment-note">{stripeWait[lang]}</p>;
    return <>
      <p className="studio-g-payment-note">
        {stripeNotice[lang]}
        {data && "revision" in data && estimate && " " + t(
          `Nếu thanh toán ngay, hàng sẽ được giữ trong ${holdDuration / 60000} phút, đến khoảng ${localTime(estimate, false)}.`,
          `Start checkout now to reserve your items for ${holdDuration / 60000} minutes, until about ${localTime(estimate, true)}.`,
        )}
      </p>
      <Button variant="zen" type="button" className="buy" disabled={pending} onClick={() => checkout(id)}>
        {mode === "reopen" ? stripeReopen[lang] : t("Thanh toán thử", "Test checkout")}
      </Button>
    </>;
  }
  return (
    <Dialog defaultOpen disablePointerDismissal={pending} onOpenChangeComplete={open => { if (!open) close(); }}>
      <StudioDialogContent container={container} lang={query.lang} data-theme={query.theme}
        className={"buyer-bag " + (data && "state" in data ? "order-dialog" : "cart-dialog")}>
        <div className="split">
          <DialogTitle className="studio-dialog-title">
            {(!data || !("state" in data) || data.state !== "held") && (
              <ZenMark state={data && "state" in data && data.state === "paid" ? "success" : "idle"} />
            )}
            {data && "state" in data
              ? (data.state === "paid" ? orderPaid : stateNames[data.state])[lang]
              : t("Giỏ hàng", "Cart")}
          </DialogTitle>
          <DialogClose render={<Button variant="zen" type="button" className="icon" />}
            aria-label={t("Đóng", "Close")}>
            <X />
          </DialogClose>
        </div>
        {data && "state" in data && data.state === "held" && (
          <div className="order-banner">
            <ZenMark state="success" />
            <div>
              <strong>{t("Đã giữ bộ sản phẩm cho bạn", "Your set is reserved")}</strong>
              <p>{holdNotice[lang]}</p>
            </div>
          </div>
        )}
        {data && "revision" in data && !ready && (
          <p>{t("Giữ hàng trong 45 phút với giá này. Chưa cần thanh toán.", "Reserve your set at this price for 45 minutes. No payment is due now.")}</p>
        )}
        {data && (
          <>
            {"state" in data && (
              <p>
                {t("Mã đơn hàng", "Order number")} · {data._id.slice(0, 8)}
                {data.state === "held" && (" · " + t("Giữ đến", "Held until") + " " +
                  localTime(new Date(new Date(data.created).getTime() + holdDuration), !!lang))}
              </p>
            )}
            {data.lines.map((l) => (
              <div className="split line" key={l.sku}>
                <img src={l.image} alt="" />
                <span>
                  {labels[l.category][lang]} {l.name}
                  <small>
                    {l.sku} × {formatCount(l.qty, !!lang)}
                  </small>
                </span>
                <b>{money(l.price * l.qty)}</b>
              </div>
            ))}
            <div className="split line">
              <strong>{t("Tổng cộng", "Total")}</strong>
              <strong>{money(totalPrice(data.lines))}</strong>
            </div>
            {"revision" in data ? (
              <>
                {ready ? paymentButton(data.revision) : (
                  <Button variant="zen" type="button" className="buy" disabled={pending} onClick={() => checkout(data.revision)}>
                    {t("Giữ hàng ngay", "Reserve this set")}
                  </Button>
                )}
                <Link className="link" prefetch={false} href={{ pathname: "/cart", query }}>{t("Mở giỏ hàng", "Open cart")}</Link>
                <p>{t("Bạn có thể sửa số lượng hoặc bỏ món trong giỏ.", "Change quantities or remove items in the cart.")}</p>
              </>
            ) : (
              data.state === "held" &&
              (ready ? paymentButton(data._id) : (
                <>
                  <DialogClose render={<Button variant="zen" type="button" className="buy" />}>{t("Tiếp tục phối", "Back to Studio")}</DialogClose>
                  <Button variant="zen" type="button"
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
                  </Button>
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
              "Chưa thể hoàn tất. Hãy tải lại trang và kiểm tra đơn hàng trước khi thử lại.",
              "We couldn’t finish your request. Reload the page and check your orders before trying again.",
            )}
          </p>
        )}
        {!data && !pending && !error && (
          <div className="cart-empty">
            <p className="zen-status" role="status">{t("Giỏ hàng đang trống", "Your cart is empty")}</p>
            {canAdd ? <>
              <div className="cart-current-set"><p>{t("Đề xuất hiện tại của Studio", "Current Studio proposal")}</p>
                <p>{t(`${formatCount(currentCount, !!lang)} món`, `${formatCount(currentCount, !!lang)} ${currentCount === 1 ? "item" : "items"}`)} · <strong>{money(currentTotal)}</strong></p></div>
              <Button variant="zen" type="button" className="buy" onClick={addSet}>{t("Thêm cả bộ vào giỏ", "Add set to cart")}</Button>
            </> : <>
              <p>{t("Chọn các món vừa ngân sách rồi thêm cả bộ vào giỏ.", "Choose a set within your budget, then add it to your cart.")}</p>
              <DialogClose render={<Button variant="zen" type="button" className="buy" />}>{t("Tiếp tục phối", "Back to Studio")}</DialogClose>
            </>}
          </div>
        )}
        {!pending && data && "state" in data && <Link className="link" prefetch={false}
          href={{ pathname: "/orders/" + data._id, query }}>{t("Xem chi tiết đơn hàng", "View order details")}</Link>}
        {!pending && !data && <Link className="link" prefetch={false}
          href={{ pathname: "/cart", query }}>{t("Mở giỏ hàng", "Open cart")}</Link>}
        {history.length > 0 && (
          <>
            <h3>{t("Đơn gần đây", "Recent orders")}</h3>
            {history.map((o) => (
              <Button variant="zen" type="button"
                key={o._id}
                className="split line"
                onClick={() => {
                  setData(o);
                  setHistory([]);
                }}
              >
                {o._id.slice(0, 8)} · {stateNames[o.state][lang]}{" "}
                <b>{money(o.total)}</b>
              </Button>
            ))}
          </>
        )}
      </StudioDialogContent>
    </Dialog>
  );
}
