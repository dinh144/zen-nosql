import { redirect } from "next/navigation";
import { cartFor, cartStock, requote } from "../../lib/purchases";
import { stripeReady } from "../../lib/stripe";
import { totalPrice } from "../../lib/match";
import { confirm } from "../actions";
import { preferences, requireRole, type Preferences } from "../navigation";
import { BuyerPage, PurchaseLines, StudioLink } from "../purchase";
import { money } from "../catalogue/display";

export default async function CartPage({ searchParams }: { searchParams: Promise<Preferences & { conflict?: string }> }) {
  const params = await searchParams;
  const buyer = await requireRole("buyer", params);
  const query = preferences(params);
  const en = query.lang === "en";
  const t = (vi: string, english: string) => en ? english : vi;
  const cart = await cartFor(buyer._id);
  const revision = cart?.revision;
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
    redirect("/cart?" + new URLSearchParams(query) + (ok ? "" : "&conflict=1"));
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
      {cart ? <div className="purchase-grid">
        <PurchaseLines lines={cart.lines} en={en} edit={edit} stock={stock ?? undefined} />
        <section className="purchase-total dir-g-panel">
          <h2>{t("Tổng cộng", "Total")}</h2>
          <strong>{money(totalPrice(cart.lines))}</strong>
          {blocked ? <p role="alert">{t("Bỏ món không còn bán hoặc giảm số lượng trước khi đặt hàng.",
            "Remove unavailable items or reduce quantities before checkout.")}</p> : <p>{stripeReady ? t("Thanh toán thử qua Stripe. Không thu tiền thật.", "Stripe test checkout. You won’t be charged.")
            : t("Giữ hàng trong 45 phút với giá này. Chưa cần thanh toán.", "Reserve these items at this price for 45 minutes. No payment is due now.")}</p>}
          <p>{t("Mỗi thay đổi sẽ cập nhật giá của cả giỏ hàng.", "Each change refreshes all cart prices.")}</p>
          <form action={checkout}><button disabled={blocked} className="dir-g-button">{stripeReady ? t("Thanh toán thử", "Test checkout") : t("Giữ hàng ngay", "Reserve this set")}</button></form>
          <StudioLink params={query} />
        </section>
      </div> : <section className="purchase-total dir-g-panel">
        <h2>{t("Giỏ hàng đang trống", "Your cart is empty")}</h2>
        <p>{t("Chọn một bộ sản phẩm trong Studio rồi thêm vào giỏ.", "Choose a set in Studio and add it to your cart.")}</p>
        <StudioLink params={query} />
      </section>}
      <p className="purchase-note">{t(
        "MongoDB · Mỗi người mua có một giỏ hàng. Khi đặt hàng, giao dịch kiểm tra giá và giữ hàng cho cả bộ.",
        "MongoDB · Each buyer has one cart. Checkout verifies prices and reserves the set in one transaction.")}</p>
    </BuyerPage>
  );
}
