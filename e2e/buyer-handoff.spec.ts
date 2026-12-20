import { expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { test } from "./fixtures";
import { carts, orders, products, sellers, users } from "../lib/db.ts";
import { attribute } from "../app/catalogue/display";
import { features } from "../lib/model.ts";

test.skip(process.env.ZEN_E2E_FIXTURE_HAIKU !== "1" ||
  process.env.ZEN_TEXT_EDITS !== "1" || process.env.ZEN_CATALOGUE_QA !== "1", "Requires fixture planner, catalogue and Stripe test mode");

for (const lang of ["vi", "en"] as const) {
  test("buyer catalogue, proposal evidence and test checkout in " + lang, async ({ page, email }) => {
    test.setTimeout(120000);
    await page.goto("/");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(crypto.randomUUID());
    await page.locator("[value=register]").click();
    await expect(page.getByRole("button", { name: "Tài khoản", exact: true })).toBeVisible();
    const buyer = (await users.findOne({ email }))!._id;
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://127.0.0.1:4419" });
    for (const [width, theme] of [[390, "light"], [390, "dark"], [1440, "light"], [1440, "dark"]] as const) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      const query = "?lang=" + lang + "&theme=" + theme;
      async function check(view: string) {
        if (view !== "dialog") await expect(page.locator("main h1")).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map(v => [v.id, v.nodes[0]?.target, v.nodes[0]?.failureSummary]), view).toEqual([]);
        if (process.env.ZEN_JUDGE_SHOTS) await page.screenshot({
          path: [process.env.ZEN_JUDGE_SHOTS, [lang, view, width, theme].join("-") + ".png"].join("/"), fullPage: true,
        });
      }
      await page.goto("/catalogue" + query + "&category=mouse");
      await expect(page.locator(".browse-grid .browse-card").first()).toBeVisible();
      await expect(page.locator(".browse ~ .browse-ask form")).toBeVisible();
      const ask = page.getByRole("link", { name: lang === "en" ? "Ask about this category" : "Hỏi về loại sản phẩm này" });
      await expect(ask).toBeVisible();
      await expect(page.getByRole("heading", { name: lang === "en" ? "Answer" : "Câu trả lời", exact: true })).toHaveCount(0);
      await ask.click();
      await expect(page).toHaveURL(/#catalogue-question$/);
      const categories = page.getByRole("navigation", { name: lang === "en" ? "Product categories" : "Loại sản phẩm" });
      if (width === 390) expect(await categories.evaluate(nav => ({
        rows: new Set(Array.from(nav.children, item => item.getBoundingClientRect().top)).size,
        scrolls: nav.scrollWidth > nav.clientWidth,
      }))).toEqual({ rows: 1, scrolls: true });
      const activeTabVisible = () => categories.evaluate(nav => {
        const chip = nav.querySelector("[aria-current=page]")!.getBoundingClientRect();
        const bounds = nav.getBoundingClientRect();
        return chip.left >= bounds.left && chip.right <= bounds.right;
      });
      await expect.poll(activeTabVisible).toBe(true);
      const current = page.locator(".catalogue-question-category");
      await expect(current).toContainText(lang === "en" ? "Mouse" : "Chuột");
      await current.getByRole("link").click();
      await categories.getByRole("link", { name: lang === "en" ? "Lamp" : "Đèn bàn", exact: true }).click();
      await expect(page).toHaveURL(/category=lamp/);
      await expect(page.locator(".browse nav [aria-current=page]")).toHaveText(lang === "en" ? "Lamp" : "Đèn bàn");
      await expect(current).toContainText(lang === "en" ? "Lamp" : "Đèn bàn");
      await page.goBack();
      await expect(page).toHaveURL(/category=mouse/);
      await expect.poll(activeTabVisible).toBe(true);
      await expect(current).toContainText(lang === "en" ? "Mouse" : "Chuột");
      await check("catalogue");
      await page.goto("/" + query);
      if (width === 1440) {
        for (const w of [1280, 1920, 1440]) {
          await page.setViewportSize({ width: w, height: w === 1920 ? 1080 : 900 });
          const photo = await page.locator(".studio-g-sample-photo").boundingBox();
          const editor = await page.locator(".studio-g-assistant").boundingBox();
          expect(photo!.x + photo!.width).toBeLessThanOrEqual(editor!.x + 1);
        }
      }
      await page.locator("#set-edit-text").fill("fixture style");
      await page.locator(".studio-g-submit-edit").click();
      await expect(page.locator("#desk-plan-title")).toBeVisible({ timeout: 25000 });
      await page.locator(".studio-proposal-details > summary").click();
      const evidence = page.locator(".desk-plan-evidence").first();
      await evidence.locator("summary").click();
      const sku = (await evidence.locator("summary").innerText()).split(" · ").at(-1)!;
      const product = (await products.findOne({ "variants.sku": sku }))!;
      const shop = (await sellers.findOne({ _id: product.seller }))!;
      await expect(evidence.locator(".desk-plan-source")).toContainText(shop.name);
      await expect(evidence.locator("dl")).toContainText(product.seller);
      const key = features[product.category];
      await expect(evidence.locator("dl")).toContainText(attribute(lang, key, product.attributes[key]));
      await check("proposal");
      await page.goto("http://127.0.0.1:4419/" + query);
      await page.getByRole("slider").press("End");
      const cart = page.getByRole("button", { name: lang === "vi" ? "Giỏ hàng" : "Cart", exact: true });
      await cart.press("Enter");
      await expect(page.getByRole("dialog").getByRole("button", { name: lang === "vi" ? "Đóng" : "Close", exact: true })).toBeFocused();
      const empty = page.getByRole("dialog");
      await expect(empty.getByRole("status")).toHaveText(lang === "vi" ? "Giỏ hàng đang trống" : "Your cart is empty");
      await expect(empty.locator(".cart-current-set")).toContainText(lang === "vi" ? "Đề xuất hiện tại của Studio" : "Current Studio proposal");
      const add = empty.getByRole("button", { name: lang === "vi" ? "Thêm cả bộ vào giỏ" : "Add set to cart" });
      const open = empty.getByRole("link", { name: lang === "vi" ? "Mở giỏ hàng" : "Open cart" });
      await page.keyboard.press("Tab");
      await expect(add).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(open).toBeFocused();
      await expect(open).toHaveCSS("text-align", "center");
      const primary = await add.boundingBox();
      const secondary = await open.boundingBox();
      expect(secondary!.x + secondary!.width / 2).toBeCloseTo(primary!.x + primary!.width / 2, 0);
      await check("dialog");
      await page.keyboard.press("Escape");
      await expect(cart).toBeFocused();
      await page.locator("[data-zen-buy-set]").click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText(lang === "vi" ? "tiếng Anh" : "English");
      await expect(dialog).toContainText("Stripe");
      await expect(dialog).toContainText("45");
      await expect(dialog).toContainText("UTC+7");
      await dialog.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)).then(() => undefined));
      await expect(dialog.locator(".buy")).toHaveCount(1);
      await expect(dialog.locator(".buy")).toHaveText(lang === "en" ? "Test checkout" : "Thanh toán thử");
      await check("dialog");
      await page.goto("http://127.0.0.1:4419/cart" + query);
      await expect(page.locator(".purchase-cart-summary")).toBeVisible();
      await expect(page.locator(".purchase-cart-summary")).toContainText("Stripe");
      await expect(page.locator(".purchase-cart-summary")).toContainText(/\d{2}:\d{2}.*UTC\+7/);
      await check("cart");
      const line = (await carts.findOne({ _id: buyer }))!.lines[0];
      const id = crypto.randomUUID();
      try {
        // Display only. No stock is reserved or paid through the provider.
        await orders.insertOne({ _id: id, buyer, created: new Date(), state: "held", lines: [line], total: line.price * line.qty });
        await page.goto("http://127.0.0.1:4419/orders/" + id + query);
        await expect(page.locator(".purchase-total")).toContainText("UTC+7");
        const copy = page.getByRole("button", { name: lang === "en" ? "Copy receipt ID" : "Sao chép mã đơn" });
        await copy.focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("dialog").filter({ hasText: lang === "en" ? "Receipt ID copied." : "Đã sao chép mã đơn." })).toBeVisible();
        await expect(copy).toBeFocused();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(id);
        await check("held");
        await orders.updateOne({ _id: id, buyer }, { $set: { created: new Date(Date.now() - 16 * 60000), stripeStarted: true } });
        await page.reload();
        await expect(page.locator(".purchase-total")).toContainText(lang === "vi" ? "31 phút" : "31 minutes");
        const reservationActions = page.locator(".purchase-total form");
        await expect(reservationActions).toHaveCount(1);
        await expect(reservationActions.getByRole("button", { name: lang === "vi" ? "Hủy giữ hàng" : "Cancel reservation" })).toBeVisible();
        await check("waiting");
        await orders.updateOne({ _id: id, buyer }, { $set: { stripeSession: "cs_test_display" } });
        await page.reload();
        await expect(page.getByRole("button", { name: lang === "vi" ? "Mở lại Stripe" : "Reopen Stripe" })).toBeVisible();
        await orders.updateOne({ _id: id, buyer }, { $set: { state: "paid" } });
        await page.reload();
        await expect(page.locator(".purchase-total")).toContainText(lang === "vi" ? "Đã thanh toán đơn hàng" : "Order paid");
        await check("paid");
      } finally {
        await orders.deleteOne({ _id: id, buyer });
        await carts.deleteOne({ _id: buyer });
      }
    }
  });
}
