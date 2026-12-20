import { expect, type APIRequestContext } from "@playwright/test";
import { test } from "./fixtures";
import { createHash, createHmac } from "node:crypto";
import { inventory, orders, products, users } from "../lib/db";
import { addSet, holdDuration, reserve } from "../lib/checkout";
import { expireHold } from "../lib/expire-holds";

const fixtureMode = process.env.ZEN_E2E_FIXTURE_HAIKU === "1";
test.use({ baseURL: "http://127.0.0.1:4419", trace: "off", video: "off", screenshot: "off" });

for (const started of [false, true]) {
  test(`Stripe-enabled reservation ${started ? "offers retry during checkout creation" : "can be cancelled before checkout"}`, async ({ page, email }) => {
    test.skip(!fixtureMode, "Runs only with provider egress blocked");
    const buyer = crypto.randomUUID();
    const token = crypto.randomUUID();
    await users.insertOne({ _id: buyer, email, role: "buyer", session: createHash("sha256").update(token).digest("hex"),
      expires: new Date(Date.now() + 300000) });
    await page.context().addCookies([{ name: "zen", value: token, url: "http://127.0.0.1:4419" }]);
    const product = await products.findOne({ "variants.sku": "G0" });
    const variant = product!.variants.find(({ sku }) => sku === "G0")!;
    const before = (await inventory.findOne({ _id: variant.sku }))!;
    const cart = (await addSet(buyer, [variant]))!;
    const order = await reserve(buyer, cart.revision);
    await orders.updateOne({ _id: order._id }, { $set: { stripeStarted: started } });

    await page.goto("/orders/" + order._id);
    await expect(page.getByRole("button", { name: "Thanh toán thử" })).toBeVisible();
    await page.getByRole("button", { name: "Hủy giữ hàng" }).click();
    if (started) {
      await expect(page.getByText("Chưa thể hoàn tất. Hãy kiểm tra lại trạng thái đơn hàng trước khi thử lại.")).toBeVisible();
    } else {
      await expect(page.getByRole("status").filter({ hasText: "Đã hủy" })).toBeVisible();
    }
    expect(await orders.findOne({ _id: order._id })).toMatchObject({ state: started ? "held" : "cancelled" });
    expect(await inventory.findOne({ _id: variant.sku })).toMatchObject({
      available: before.available - Number(started), held: before.held + Number(started),
    });
  });
}

test("an unpaid reservation reopens and returns stock exactly once at expiry", async ({ page, email }) => {
  test.skip(!fixtureMode, "Local fixture only");
  const buyer = crypto.randomUUID();
  const token = crypto.randomUUID();
  await users.insertOne({ _id: buyer, email, role: "buyer", session: createHash("sha256").update(token).digest("hex"),
    expires: new Date(Date.now() + 300000) });
  await page.context().addCookies([{ name: "zen", value: token, url: "http://127.0.0.1:4419" }]);
  const variant = (await products.findOne({ "variants.sku": "G0" }))!.variants.find(({ sku }) => sku === "G0")!;
  const before = await inventory.findOne({ _id: variant.sku });
  const cart = (await addSet(buyer, [variant]))!;
  const order = await reserve(buyer, cart.revision);
  const path = "/orders/" + order._id;
  await page.goto(path);
  await expect(page.getByRole("button", { name: "Thanh toán thử" })).toBeVisible();
  await page.goto("/orders");
  await page.locator(`a[href^="${path}"]`).first().click();
  await expect(page.getByRole("button", { name: "Hủy giữ hàng" })).toBeVisible();
  const deadline = new Date(order.created.getTime() + holdDuration + 1000);
  await expireHold(order, deadline);
  await expireHold(order, deadline);
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Đã hết hạn giữ hàng" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Thanh toán thử" })).toHaveCount(0);
  expect(await inventory.findOne({ _id: variant.sku })).toMatchObject({ available: before!.available, held: before!.held });
});

async function deliver(request: APIRequestContext, type: string, id: string) {
  const data = JSON.stringify({ livemode: false, type, data: { object: { id } } });
  const time = Math.floor(Date.now() / 1000);
  const digest = createHmac("sha256", "whsec_zen_playwright_local_fixture")
    .update(time + "." + data).digest("hex");
  const url = "http://127.0.0.1:4419/stripe/webhook";
  expect((await request.post(url, {
    data, headers: { "Stripe-Signature": "t=" + time + ",v1=" + "0".repeat(64) },
  })).status()).toBe(400);
  expect((await request.post(url, {
    data, headers: { "Stripe-Signature": "t=" + time + ",v1=" + digest },
  })).status()).toBe(200);
}

for (const [title, number] of [
  ["accepted card settles payment", "4242424242424242"],
  ["declined card preserves the hold until expiry", "4000000000000002"],
] as const) {
  test(title, async ({ page, email }) => {
    test.skip(fixtureMode, "Live Stripe is disabled in fixture mode");
    test.skip(!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_"), "Stripe test credentials unavailable");
    test.setTimeout(90_000);
    const before = new Map((await inventory.find({
      _id: { $in: Array.from({ length: 12 }, (_, i) => "G" + i) },
    }).toArray()).map((stock) => [stock._id, stock]));
    await page.goto("/?studio=1");
    await page.getByRole("slider").press("End");
    await page.getByRole("button", { name: "Thêm cả bộ vào giỏ" }).click();
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(crypto.randomUUID());
    await page.locator("[data-register]").click();
    await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
    await page.locator("[value=register]").click();
    await expect(page.getByText("Không thu tiền thật")).toBeVisible();
    await page.getByRole("button", { name: "Thanh toán thử" }).click();
    await page.waitForURL("https://checkout.stripe.com/**", { timeout: 30_000 });
    const buyer = await users.findOne({ email });
    const order = await orders.findOne({ buyer: buyer!._id, state: "held" });
    expect(order?.stripeSession?.startsWith("cs_test_")).toBe(true);
    for (const line of order!.lines) {
      const previous = before.get(line.sku)!;
      expect(await inventory.findOne({ _id: line.sku })).toMatchObject({
        available: previous.available - line.qty,
        held: previous.held + line.qty,
      });
    }
    let form = page.mainFrame();
    await expect.poll(async () => {
      for (const frame of page.frames()) {
        if (await frame.locator("#payment-numberInput, #cardNumber").first().isVisible()) {
          form = frame;
          return true;
        }
      }
      return false;
    }, { timeout: 20_000 }).toBe(true);
    await form.locator("#linkAuthentication-emailInput, input#email").fill(email);
    await form.locator("#payment-numberInput, #cardNumber").fill(number);
    await form.locator("#payment-expiryInput, #cardExpiry").fill("1234");
    await form.locator("#payment-cvcInput, #cardCvc").fill("123");
    await form.locator("#payment-nameInput, #billingName").fill("Zen Test");
    const postal = form.locator("#billingPostalCode, [name=postalCode]");
    if (await postal.first().isVisible()) await postal.first().fill("10001");
    const optIn = form.locator("#payment-linkOptInInput");
    if (await optIn.isVisible() && await optIn.isChecked()) await optIn.uncheck();
    const forwarded = process.env.STRIPE_FORWARD === "1";
    if (forwarded && number.startsWith("4242")) {
      await page.route("**/paid?**", async (route) => {
        // Prove the forwarded event settles before the browser return can update the order.
        try {
          await expect.poll(async () => (await orders.findOne({ _id: order!._id }))?.state,
            { timeout: 20_000 }).toBe("paid");
        } catch {
          await route.abort();
          return;
        }
        await route.continue();
      });
    }
    await form.getByRole("button", { name: /^Pay(?:\s|$)/i }).last().click();


    if (number.startsWith("4242")) {
      await expect(page.getByRole("status").filter({ hasText: "Đã thanh toán đơn hàng" })).toBeVisible({ timeout: 35_000 });
      expect(new URL(page.url()).pathname).toBe("/orders/" + order!._id);
      expect((await orders.findOne({ _id: order!._id }))?.state).toBe("paid");
      if (!forwarded) await deliver(page.request, "checkout.session.completed", order!.stripeSession!);
    } else {
      await expect(form.getByText(/card was declined|card has been declined|thẻ.*từ chối/i).first()).toBeVisible({ timeout: 30_000 });
      expect((await orders.findOne({ _id: order!._id }))?.state).toBe("held");
      const due = order!.created.getTime() + holdDuration;
      await expireHold(order!, new Date(due - 1));
      expect((await orders.findOne({ _id: order!._id }))?.state).toBe("held");
      await expireHold(order!, new Date(due));
      expect((await orders.findOne({ _id: order!._id }))?.state).toBe("expired");
      if (!forwarded) await deliver(page.request, "checkout.session.expired", order!.stripeSession!);
    }
    for (const line of order!.lines) {
      const previous = before.get(line.sku)!;
      expect(await inventory.findOne({ _id: line.sku })).toMatchObject({
        available: previous.available - (number.startsWith("4242") ? line.qty : 0),
        held: previous.held,
      });
    }
  });
}
