import { redirect } from "next/navigation";
import { cartFor, cartStock, requote } from "../../lib/purchases";
import { stripeReady } from "../../lib/stripe";
import { holdDuration } from "../../lib/hold-duration";
import { validSku } from "../../lib/model";
import { totalPrice } from "../../lib/match";
import { confirm } from "../actions";
import { preferences, requireRole, type Preferences } from "../navigation";
import { BuyerPage, PurchaseLines, StudioLink } from "../purchase";
import { priceFormatter } from "../catalogue/display";

export default async function CartPage({ searchParams }: { searchParams: Promise<Preferences & { conflict?: string; line?: string; updated?: string }> }) {
  const params = await searchParams;
  const buyer = await requireRole("buyer", params);
  const query = preferences(params);
  const en = query.lang === "en";
  const money = priceFormatter(en);
  const t = (vi: string, english: string) => en ? english : vi;
  const cart = await cartFor(buyer._id);
  const revision = cart?.revision;
  const total = cart && money(totalPrice(cart.lines));
  const holdTime = t(`${holdDuration / 60000} phút`, `${holdDuration / 60000} minutes`);
  const units = cart?.lines.reduce((count, line) => count + line.qty, 0) ?? 0;
  const stock = cart && await cartStock(cart.lines);
  const blocked = cart?.lines.some((line) => (stock?.get(line.sku) ?? 0) < line.qty);
  async function edit(sku: string, form: FormData) {
    "use server";
    const owner = await requireRole("buyer", query);
    const action = form.get("action");
    const quantity = form.get("qty");
    const ok = revision && (action === "remove" ||
      (action === "update" && typeof quantity === "string" && /^[1-9]\d*$/.test(quantity))) &&
      await requote(owner._id, revision, sku, action === "remove" ? "0" : String(quantity));
    const next = new URLSearchParams(query);
    if (ok) next.set("updated", "1");
    else {
      next.set("conflict", "1");
      if (validSku(sku)) next.set("line", sku);
    }
    redirect("/cart?" + next);
  }
  async function checkout() {
    "use server";
    if (!revision) return;
    const result = await confirm(revision, query);
    const suffix = new URLSearchParams(query);
    if (!result) redirect("/cart?conflict=1&" + suffix);
    redirect(result.url ?? "/orders/" + encodeURIComponent(result.order._id) + "?" + suffix);
  }
  return (
    <BuyerPage params={query} path="/cart" title={t("Giỏ hàng", "Cart")}>
      {params.conflict === "1" && <p role="alert" className="purchase-alert">{t(
        "Giỏ hàng, giá hoặc số lượng có thể đã thay đổi. Kiểm tra lại trước khi đặt hàng.",
        "Your cart, prices or stock may have changed. Review them before trying again.")}</p>}
      <p className="browse-note">{t("Sản phẩm hư cấu. Ảnh chỉ để minh họa.", "Fictional products. Images are illustrative.")}</p>
      {cart ? <div className="purchase-grid purchase-cart-grid">
        <section className="purchase-total purchase-cart-summary dir-g-panel">
          <p>{t(`${units} món`, `${units} ${units === 1 ? "item" : "items"}`)}</p>
          <h2>{t("Tổng cộng", "Total")}</h2>
          <strong>{total}</strong>
          <span className="purchase-announcement" role="status">
            {params.updated === "1" && t(`Đã cập nhật giỏ hàng. Tổng cộng ${total}`, `Cart updated. Total ${total}`)}
          </span>
          {blocked ? <p role="alert">{t("Bỏ món không còn bán hoặc giảm số lượng trước khi đặt hàng.",
            "Remove unavailable items or reduce quantities before checkout.")}</p> : <p>{stripeReady ? t("Thanh toán thử qua Stripe. Không thu tiền thật.", "Stripe test checkout. You won’t be charged.")
            : t(`Giữ hàng ${holdTime} · Chưa cần thanh toán`, `Reserve for ${holdTime} · No payment required`)}</p>}
          <p>{t("Mỗi thay đổi sẽ cập nhật giá của cả giỏ hàng.", "Prices update whenever you change your cart.")}</p>
          <form action={checkout} className="purchase-reserve">
            <div className="purchase-reserve-total">
              <strong>{total}</strong>
              <small>{stripeReady ? t("Thanh toán thử", "Test payment") : t(`Giữ ${holdTime}`, `${holdTime} hold`)}</small>
            </div>
            <button disabled={blocked} className="dir-g-button">{stripeReady ? t("Thanh toán thử", "Test checkout") : t("Giữ hàng ngay", "Reserve this set")}</button>
          </form>
          <StudioLink params={query} />
        </section>
        <PurchaseLines lines={cart.lines} en={en} edit={edit} stock={stock ?? undefined} conflictSku={params.conflict === "1" && validSku(params.line) ? params.line : undefined} />
      </div> : <section className="purchase-total dir-g-panel">
        <h2>{t("Giỏ hàng đang trống", "Your cart is empty")}</h2>
        <p>{t("Chọn một bộ sản phẩm trong Studio rồi thêm vào giỏ.", "Choose a set in Studio and add it to your cart.")}</p>
        <StudioLink params={query} />
      </section>}
    </BuyerPage>
  );
}
