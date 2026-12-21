import { CheckoutForm } from "./checkout-form";
import "./cart.css";
import { Alert } from "@/components/ui/alert";
import { cartLineInput } from "../../lib/forms/commerce";
import { formFields } from "../../lib/forms/fields";
import { Button } from "../../components/ui/button";
import { localTime, stripeNotice } from "../order-states";
import { pageTitle } from "../page-title";
import type { QuantityAction } from "./quantity-form";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cartFor, cartStock, requote } from "../../lib/purchases";
import { stripeReady } from "../../lib/stripe";
import { holdDuration } from "../../lib/hold-duration";
import { totalPrice } from "../../lib/match";
import { confirm } from "../actions";
import { preferences, requireRole, type Preferences } from "../navigation";
import { PurchaseLines } from "../purchase-lines";
import { BuyerPage, StudioLink } from "../purchase";
import { formatCount, priceFormatter } from "../catalogue/display";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Giỏ hàng", "Cart");
}

export default async function CartPage({ searchParams }: { searchParams: Promise<Preferences & { conflict?: string }> }) {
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
  const holdUntil = localTime(new Date(Date.now() + holdDuration), en);
  const units = cart?.lines.reduce((count, line) => count + line.qty, 0) ?? 0;
  const stock = cart && await cartStock(cart.lines);
  const blocked = cart?.lines.some((line) => (stock?.get(line.sku) ?? 0) < line.qty);
  async function edit(sku: string, _previous: Parameters<QuantityAction>[0], form: FormData) {
    "use server";
    const owner = await requireRole("buyer", query);
    const money = priceFormatter(query.lang === "en");
    const t = (vi: string, english: string) => query.lang === "en" ? english : vi;
    const fields = formFields(form, ["action", "qty"]);
    const parsed = cartLineInput(query.lang).safeParse({ ...fields, revision, sku });
    const ok = parsed.success && await requote(owner._id, parsed.data.revision, parsed.data.sku,
      parsed.data.action === "remove" ? "0" : parsed.data.qty);
    if (fields.action === "remove") redirect("/cart?" + new URLSearchParams(query) + (ok ? "" : "&conflict=1"));
    revalidatePath("/cart");
    const updated = ok ? await cartFor(owner._id) : null;
    const line = updated?.lines.find(line => line.sku === sku);
    return updated && line
      ? { ok: true, message: t(`${line.name}: đã cập nhật số lượng thành ${formatCount(line.qty, query.lang === "en")}. Tổng giỏ hàng ${money(totalPrice(updated.lines))}.`,
          `${line.name}: quantity updated to ${formatCount(line.qty, query.lang === "en")}. Cart total ${money(totalPrice(updated.lines))}.`) }
      : { ok: false, message: t("Chưa cập nhật được món này. Kiểm tra số lượng còn bán và số lượng đã nhập.",
          "Couldn’t update this item. Check the available stock and quantity.") };
  }
  async function checkout() {
    "use server";
    if (!revision) return;
    const result = await confirm(revision, query);
    const suffix = new URLSearchParams(query);
    if (!result) redirect("/cart?conflict=1&" + suffix);
    redirect(result.url ?? "/orders/" + encodeURIComponent(result.order._id) + "?" + suffix);
  }
  async function reserveCash() {
    "use server";
    if (!revision) return;
    const result = await confirm(revision, query, true);
    const suffix = new URLSearchParams(query);
    redirect(result ? "/orders/" + encodeURIComponent(result.order._id) + "?" + suffix : "/cart?conflict=1&" + suffix);
  }
  const checkoutButton = <Button variant="zen" type="submit" disabled={blocked} className="dir-g-button">
    {stripeReady ? t("Thanh toán thử", "Test checkout") : t("Giữ hàng ngay", "Reserve this set")}
  </Button>;
  const footer = cart ? <CheckoutForm action={checkout} revision={cart.revision} lang={query.lang} className="purchase-reserve">
    <div className="purchase-reserve-total">
      <strong>{total}</strong>
      <small>{stripeReady ? t("Thanh toán thử", "Test checkout") : t(`Giữ ${holdTime}`, `${holdTime} hold`)}</small>
    </div>
    {checkoutButton}
  </CheckoutForm> : undefined;
  return (
    <BuyerPage params={query} path="/cart" title={t("Giỏ hàng", "Cart")} footer={footer}>
      {params.conflict === "1" && <Alert className="purchase-alert">{t(
        "Giỏ hàng, giá hoặc số lượng có thể đã thay đổi. Kiểm tra lại trước khi đặt hàng.",
        "Your cart, prices or stock may have changed. Review them before trying again.")}</Alert>}
      {cart ? <div className="purchase-grid purchase-cart-grid">
        <PurchaseLines lines={cart.lines} en={en} edit={edit} revision={revision} stock={stock ?? undefined} />
        <section className="purchase-total purchase-cart-summary dir-g-panel">
          <div className="purchase-row">
            <h2>{t("Tổng cộng", "Total")}</h2>
            <p>{t(`${formatCount(units, en)} món`, `${formatCount(units, en)} ${units === 1 ? "item" : "items"}`)}</p>
          </div>
          <strong>{total}</strong>
          {blocked ? <p role="alert">{t("Bỏ món không còn bán hoặc giảm số lượng trước khi đặt hàng.",
            "Remove unavailable items or reduce quantities before checkout.")}</p> : <p>{stripeReady ? stripeNotice[en ? 1 : 0] + " " + t(`Nếu thanh toán ngay, hàng sẽ được giữ ${holdTime}, đến khoảng ${holdUntil}.`, `If you check out now, we reserve your items for ${holdTime}, until about ${holdUntil}.`)
            : t(`Giữ ngay trong ${holdTime}, đến khoảng ${holdUntil}. Chưa cần thanh toán.`, `Reserve now for ${holdTime}, until about ${holdUntil}. No payment required.`)}</p>}
          <p>{t("Mỗi thay đổi sẽ cập nhật giá của cả giỏ hàng.", "Prices update whenever you change your cart.")}</p>
          <CheckoutForm action={checkout} revision={cart.revision} lang={query.lang} className="purchase-checkout">{checkoutButton}</CheckoutForm>
          {stripeReady && !blocked && <CheckoutForm action={reserveCash} revision={cart.revision} lang={query.lang} className="purchase-cash">
            <Button type="submit" variant="outline">{t("Trả tiền mặt khi nhận hàng", "Pay cash on delivery")}</Button>
            <small>{t(`Giữ hàng ${holdTime} để cửa hàng xác nhận.`, `Held for ${holdTime} while the shop confirms.`)}</small>
          </CheckoutForm>}
          <StudioLink params={query} />
        </section>
      </div> : <section className="purchase-total dir-g-panel">
        <h2>{t("Giỏ hàng đang trống", "Your cart is empty")}</h2>
        <p>{t("Chọn một bộ sản phẩm trong Studio rồi thêm vào giỏ.", "Choose a set in Studio and add it to your cart.")}</p>
        <StudioLink params={query} />
      </section>}
      <p className="purchase-note">{t("Sản phẩm hư cấu. Ảnh chỉ để minh họa.", "Fictional products. Images are illustrative.")}</p>
    </BuyerPage>
  );
}
