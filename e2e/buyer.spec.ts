import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { createHash } from "node:crypto";
import { MongoClient } from "mongodb";
import { db as appDb } from "../lib/db.ts";
import type { Cart, Product, User } from "../lib/model";

const client = new MongoClient(process.env.MONGODB_URI!);
const db = client.db(appDb.databaseName);
const users = db.collection<User>("users");
const carts = db.collection<Cart>("carts");
const buyer = crypto.randomUUID();
const token = crypto.randomUUID();

test.beforeAll(async () => {
  await users.insertOne({
    _id: buyer, role: "buyer", email: buyer + "@example.test",
    session: createHash("sha256").update(token).digest("hex"),
    expires: new Date(Date.now() + 300000),
  });
});
test.afterAll(async () => {
  await db.collection("aiUsage").deleteMany({ buyer });
  await carts.deleteOne({ _id: buyer });
  await users.deleteOne({ _id: buyer });
  await client.close();
});

async function login(page: Page) {
  await page.goto("/");
  await page.context().addCookies([{ url: page.url(), name: "zen", value: token }]);
}

test("budget minimum keeps checkout visible and preserves keyboard focus", async ({ page }) => {
  test.setTimeout(120000);
  await login(page);
  for (const lang of ["vi", "en"]) for (const width of [320, 390, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    await page.goto("/?lang=" + lang);
    const slider = page.getByRole("slider");
    await slider.focus();
    await slider.press("Home");
    const checkout = page.locator(".board .checkout").first();
    const minimum = checkout.locator(".studio-minimum-budget");
    const action = minimum.getByRole("button");
    await expect(action).toContainText(lang === "vi" ? "1.800.000" : "1,800,000");
    const geometry = await checkout.evaluate(element => {
      const total = element.querySelector(".total")!.getBoundingClientRect();
      const button = element.querySelector(".buy")!.getBoundingClientRect();
      const row = element.querySelector(".studio-minimum-budget")!.getBoundingClientRect();
      return { total: [total.left, total.right, total.top, total.bottom], button: [button.left, button.right, button.top, button.bottom], row: [row.left, row.right, row.top, row.bottom] };
    });
    expect(geometry.total[1]).toBeLessThanOrEqual(geometry.button[0] + 1);
    expect(geometry.row[2]).toBeGreaterThanOrEqual(Math.max(geometry.total[3], geometry.button[3]) - 1);
    for (const selector of [".total strong", ".studio-g-details-link", ".buy", ".studio-minimum-budget button"]) {
      await checkout.locator(selector).scrollIntoViewIfNeeded();
      expect(await checkout.locator(selector).evaluate(element => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2);
        return !!hit && (element === hit || element.contains(hit));
      }), selector).toBe(true);
    }
    await action.focus();
    await action.press("Enter");
    await expect(slider).toBeFocused();
    await expect(slider).toHaveAttribute("aria-valuenow", "1800000");
    await expect(checkout.locator(".buy")).toBeEnabled();
    await expect(page.locator(".studio-budget-feedback").first()).toContainText(lang === "vi" ? "các món vẫn giữ nguyên" : "set unchanged");
  }
});

async function capture(page: Page, path: string, name: string) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const theme of ["light", "dark"]) {
      await page.goto(path + "?theme=" + theme);
      await expect(page.locator("main.purchases")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const links = page.locator(".zen-links");
      expect(await links.evaluate((nav) => nav.scrollWidth <= nav.clientWidth &&
        new Set(Array.from(nav.children, (a) => a.getBoundingClientRect().top)).size === 1)).toBe(true);
      await expect(page.getByRole("link", { name: "Giỏ hàng", exact: true })).toBeInViewport();
      const violations = (await new AxeBuilder({ page }).analyze()).violations;
      expect(violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
      if (process.env.ZEN_BUYER_SHOTS) {
        await page.screenshot({ path: process.env.ZEN_BUYER_SHOTS + "/" + name + "-" + width + "-" + theme + ".png", fullPage: true });
      }
    }
  }
}

test("Studio shows the portrait for a legacy cart without rewriting the quote", async ({ page }) => {
  const lamp = (await db.collection<Product>("products").findOne({ _id: "P0" }))!;
  const line = { ...lamp.variants[0], qty: 1, name: lamp.name, category: lamp.category, seller: lamp.seller, image: "/item-0.webp" };
  const cart = { _id: buyer, revision: crypto.randomUUID(), lines: [line] };
  await carts.insertOne(cart);
  try {
    await login(page);
    await page.reload();
    await page.getByRole("button", { name: "Giỏ hàng", exact: true }).click();
    await expect(page.locator(".cart-dialog .line img")).toHaveAttribute("src", "/portraits/v1/lamp-tangerine-dome.webp");
    expect(await carts.findOne({ _id: buyer })).toEqual(cart);
  } finally {
    await carts.deleteOne({ _id: buyer });
  }
});

test("a stale tab restores the winning quantity before retrying", async ({ page, context }) => {
  const item = (await db.collection<Product>("products").findOne({ _id: "P0" }))!;
  const line = { ...item.variants[0], qty: 1, name: item.name, category: item.category, seller: item.seller, image: item.images[0] };
  await login(page);
  const other = await context.newPage();
  await carts.insertOne({ _id: buyer, revision: crypto.randomUUID(), lines: [line] });
  try {
    await page.goto("/cart?lang=en");
    await other.goto("/cart?lang=en");
    const qty = page.getByRole("spinbutton");
    await qty.fill("2");
    await other.getByRole("spinbutton").fill("3");
    await other.getByRole("button", { name: "Update" }).click();
    await expect(other.getByRole("status")).toContainText("quantity updated to 3");
    const update = page.getByRole("button", { name: "Update" });
    await update.click();
    await expect(page.getByRole("status")).toContainText("Couldn’t update");
    await expect(qty).toHaveValue("3");
    await update.click();
    await expect(page.getByRole("status")).toContainText("quantity updated to 3");
    expect((await carts.findOne({ _id: buyer }))!.lines[0].qty).toBe(3);
  } finally {
    await other.close();
    await carts.deleteOne({ _id: buyer });
  }
});

test("large quantities are localized for display but plain for editing", async ({ page }) => {
  const item = (await db.collection<Product>("products").findOne({ _id: "P0" }))!;
  const line = { ...item.variants[0], qty: 1234, name: item.name, category: item.category, seller: item.seller, image: item.images[0] };
  await login(page);
  await carts.insertOne({ _id: buyer, revision: crypto.randomUUID(), lines: [line] });
  try {
    for (const [lang, count] of [["vi", "1.234"], ["en", "1,234"]]) {
      await page.goto("/cart?lang=" + lang);
      await expect(page.locator(".purchase-cart-summary p").first()).toContainText(count);
      await expect(page.locator(".purchase-line")).toContainText(count + " ×");
      await expect(page.getByRole("spinbutton")).toHaveValue("1234");
    }
  } finally {
    await carts.deleteOne({ _id: buyer });
  }
});

test("slow buyer navigation announces the destination is loading", async ({ page }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  await login(page);
  await page.goto("/orders?lang=en");
  for (const [path, selector] of [
    ["/catalogue", '.zen-links a[href^="/catalogue"]'],
    ["/products/", ".browse-card"],
    ["/cart", '.zen-controls a[href^="/cart"]'],
  ]) {
    const gate = Promise.withResolvers<void>();
    await page.route(url => url.pathname.startsWith(path), async route => {
      await gate.promise;
      await route.continue();
    });
    try {
      await page.locator(selector).first().click();
      await expect(page.getByRole("status").filter({ hasText: "Loading…" })).toBeVisible();
    } finally {
      gate.resolve();
    }
    await page.waitForURL(url => url.pathname.startsWith(path));
    await expect(page.getByText("Loading…", { exact: true })).toHaveCount(0);
  }
});

test("buyer cart is private, priced by shop and stable on refresh", async ({ page }) => {
  await page.goto("/cart");
  await expect(page).toHaveURL(/\/$/);
  await login(page);
  await page.goto("/cart");
  await expect(page.getByText("Giỏ hàng đang trống")).toBeVisible();
  await capture(page, "/cart", "cart-empty");
  const products = await db.collection<Product>("products").find({ _id: { $in: ["P0", "P1", "P2", "P3"] } }).toArray();
  const lines = products.map((p) => ({ ...p.variants[0], qty: 1, name: p.name, category: p.category, seller: p.seller, image: p.images[0] }));
  const revision = crypto.randomUUID();
  const unavailable = [1, 2].map(() => ({ ...lines[0], sku: crypto.randomUUID() }));
  await carts.insertOne({ _id: buyer, revision, lines: [...unavailable, ...lines] });
  await page.reload();
  const reserve = page.getByRole("button", { name: "Giữ hàng ngay" });
  for (const count of [2, 1]) {
    await expect(reserve).toBeDisabled();
    const affected = page.locator(".purchase-item").filter({ hasText: "Không còn hàng" });
    await expect(affected).toHaveCount(count);
    await affected.first().getByRole("button", { name: "Bỏ món" }).click();
  }
  await expect(reserve).toBeEnabled();
  const recovered = (await carts.findOne({ _id: buyer }))!.revision;
  expect(recovered).not.toBe(revision);
  await capture(page, "/cart", "cart");
  expect((await carts.findOne({ _id: buyer }))?.revision).toBe(recovered);
  await expect(page.locator(".purchase-line")).toHaveCount(4);
  const thumbnails = page.locator(".purchase-line img");
  await expect(thumbnails.first()).toHaveAttribute("loading", "eager");
  await expect.poll(() => thumbnails.first().evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.purchase-line img[loading="lazy"]')).toHaveCount(3);
  for (const viewport of [{ width: 360, height: 740 }, { width: 640, height: 406 }]) {
    await page.setViewportSize(viewport);
    const reserveBar = page.locator(".purchase-reserve");
    await expect(reserveBar).toBeInViewport();
    const studio = page.locator(".purchase-cart-summary .purchase-link");
    expect((await studio.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    for (const control of await page.locator(".purchase-stock").locator('input[name="qty"], button').all()) {
      await control.scrollIntoViewIfNeeded();
      await control.focus();
      const [target, bar] = await Promise.all([control.boundingBox(), reserveBar.boundingBox()]);
      expect(target!.y + target!.height).toBeLessThanOrEqual(bar!.y);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const first = page.locator(".purchase-item").first();
  await first.getByRole("spinbutton").fill("2");
  const update = first.getByRole("button", { name: "Cập nhật" });
  await update.press("Enter");
  await expect(update).toBeFocused();
  const announcement = first.getByRole("status");
  await expect(announcement).toContainText("đã cập nhật số lượng thành 2");
  await expect(announcement).toContainText(await page.locator(".purchase-cart-summary > strong").innerText());
  await expect.poll(async () => (await carts.findOne({ _id: buyer }))?.lines[0].qty).toBe(2);
  const updated = (await carts.findOne({ _id: buyer }))!;
  const total = updated.lines.reduce((amount, line) => amount + line.price * line.qty, 0);
  await expect(announcement).toContainText(total.toLocaleString("vi-VN"));
  await expect(page.locator(".purchase-reserve-total")).toContainText(total.toLocaleString("vi-VN"));
  await expect(page.locator(".purchase-reserve-total")).toContainText("45 phút");
  await carts.updateOne({ _id: buyer }, { $set: { revision: crypto.randomUUID() } });
  await first.getByRole("button", { name: "Cập nhật" }).click();
  await expect(first.getByText("Chưa cập nhật được món này.", { exact: false })).toBeVisible();
  await first.getByRole("button", { name: "Bỏ món" }).click();
  await expect(page.locator(".purchase-item")).toHaveCount(3);
  await page.getByRole("link", { name: "EN", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Cart", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "VI", exact: true })).toBeFocused();
  await carts.updateOne({ _id: buyer }, { $set: { revision: crypto.randomUUID() } });
  await page.getByRole("button", { name: "Reserve this set" }).press("Enter");
  await expect(page.locator(".purchase-alert")).toBeVisible();
  await page.goto("/paid?id=invalid");
  await expect(page).toHaveURL(/payment=unverified/);
});

test("private recent orders include seeded receipts and support live reservation release", async ({ page }) => {
  const orders = db.collection<import("../lib/model").Order>("orders");
  const stock = db.collection<import("../lib/model").Stock>("inventory");
  const products = db.collection<Product>("products");
  const id = crypto.randomUUID();
  const foreign = crypto.randomUUID();
  const seedId = "O" + Date.now().toString().slice(-11);
  const product = (await products.findOne({ _id: "P0" }))!;
  const sku = "G" + Date.now();
  const line = { sku, name: product.name, category: product.category, seller: product.seller,
    image: product.images[0], price: product.variants[0].price, qty: 2 };
  try {
    await login(page);
    await page.goto("/orders");
    await expect(page.getByText("Bạn chưa có đơn hàng.")).toBeVisible();
    await capture(page, "/orders", "orders-empty");
    await products.insertOne({ ...product, _id: id, variants: [{ sku, price: line.price }] });
    await stock.insertOne({ _id: sku, available: 5, held: 0 });
    await orders.insertMany([seedId, foreign].map((_id, index) => ({
      _id, buyer: index ? foreign : buyer, state: "shipped", created: new Date(Date.now() - 86400000),
      lines: [line], total: line.price * 2, stripeSession: "privateSession",
    })));
    await page.goto("/orders/" + foreign);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    await carts.replaceOne({ _id: buyer }, { revision: id, lines: [line] }, { upsert: true });
    await page.goto("/cart");
    await page.getByRole("button", { name: "Giữ hàng ngay" }).click();
    await expect(page).toHaveURL(new RegExp("/orders/" + id));
    await expect(page.getByText("Đã giữ cho bạn · 2")).toBeVisible();
    await expect(page.getByText("Còn bán ngoài đơn · 3")).toBeVisible();
    await capture(page, "/orders", "orders");
    await expect(page.locator(".purchase-order")).toHaveCount(2);
    await page.locator(".purchase-order").last().press("Enter");
    await expect(page.getByRole("status")).toContainText("Đã gửi hàng");
    expect(await page.content()).not.toContain("privateSession");
    await page.getByRole("link", { name: "Về danh sách đơn hàng" }).click();
    await page.locator(".purchase-order").first().click();
    await expect(page.getByText(/Giữ đến/)).toBeVisible();
    await expect(page.locator(".purchase-line")).toContainText("Đèn bàn · " + sku);
    await expect(page.locator(".purchase-line")).not.toContainText(id);
    await expect(page.getByText(/Khi hết hạn giữ hàng, hệ thống tự động trả các món chưa thanh toán về kho/)).toBeVisible();
    await capture(page, "/orders/" + id, "receipt");
    await page.getByRole("button", { name: "Hủy giữ hàng" }).click();
    await expect(page.getByRole("status")).toContainText("Đã hủy");
    await page.getByRole("link", { name: "Kiểm tra lại tình trạng hàng" }).click();
    await expect(page.getByText("Còn bán ngoài đơn · 5")).toBeVisible();
    await expect(page.getByText("Đã giữ cho bạn · 2")).toHaveCount(0);
    expect(await stock.findOne({ _id: sku })).toMatchObject({ available: 5, held: 0 });
  } finally {
    await orders.deleteMany({ _id: { $in: [id, seedId, foreign] } });
    await stock.deleteOne({ _id: sku });
    await products.deleteOne({ _id: id });
  }
});

test("a buyer can reopen an older photo privately and return to the sample", async ({ page }) => {
  const { mkdir, writeFile, unlink } = await import("node:fs/promises");
  const sharp = (await import("sharp")).default;
  const scenes = db.collection<import("../lib/model").Scene>("scenes");
  const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  await login(page);
  await page.goto("/scenes");
  await expect(page.getByText(/Bạn chưa có ảnh nào/)).toBeVisible();
  await capture(page, "/scenes", "scenes-empty");
  try {
    await mkdir(".photos", { recursive: true });
    const image = await sharp("public/desk.webp").resize(720).jpeg().toBuffer();
    for (const id of ids) await writeFile(".photos/" + id, image, { flag: "wx" });
    await scenes.insertMany(ids.map((_id, i) => ({
      _id, buyer: i === 2 ? crypto.randomUUID() : buyer, created: new Date(Date.now() - i * 86400000),
      slots: [{ category: i ? "lamp" : "keyboard", uncertain: false, attributes: i ? "Đèn màu cam" : "Bàn phím",
        box: [0.1, 0.1, 0.5, 0.5] }],
    })));
    await capture(page, "/scenes", "scenes");
    await expect(page.locator(".scene-card")).toHaveCount(2);
    const previews = page.locator(".scene-card img");
    await expect(previews.first()).toHaveAttribute("loading", "eager");
    await expect(previews.last()).toHaveAttribute("loading", "lazy");
    await expect.poll(() => previews.first().evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator(".scene-card h2")).toHaveText(["Góc bàn · 1 món", "Góc bàn · 1 món"]);
    await expect(page.locator(".scene-card li")).toHaveText(["Bàn phím", "Đèn bàn"]);
    await page.locator(".scene-card").last().press("Enter");
    await expect(page.locator(".studio-g-review textarea").first()).toHaveValue("Đèn màu cam");
    await expect(page.locator(".photo img[src^='/photos/']").first()).toHaveAttribute("src", "/photos/" + ids[1]);
    await page.getByRole("button", { name: "Xem ảnh mẫu" }).click();
    await expect(page.locator(".studio-g-sample-photo")).toBeVisible();
    await page.goto("/?scene=" + ids[2]);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    expect((await page.request.get("/photos/" + ids[2])).status()).toBe(404);
    await page.goto("/");
    await expect(page.locator(".studio-g-sample-photo")).toBeVisible();
    await expect(page.locator(".studio-g-quick-swap")).toHaveCount(0);
    await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Ảnh của tôi" }).click();
    await expect(page.locator(".scene-card")).toHaveCount(2);
  } finally {
    await scenes.deleteMany({ _id: { $in: ids } });
    await Promise.all(ids.map((id) => unlink(".photos/" + id).catch(() => undefined)));
  }
});

test("uploaded photo markers stay inside the image and remain hit-testable", async ({ page }) => {
  const { mkdir, writeFile, unlink } = await import("node:fs/promises");
  const sharp = (await import("sharp")).default;
  const scenes = db.collection<import("../lib/model").Scene>("scenes");
  const ids: string[] = [];
  await mkdir(".photos", { recursive: true });
  try {
    await login(page);
    for (const [width, height, count, viewport] of [[1000, 424, 8, 390], [1000, 200, 4, 390], [1000, 667, 4, 1440]]) {
      const id = crypto.randomUUID();
      ids.push(id);
      await writeFile(".photos/" + id, await sharp({ create: { width, height, channels: 3, background: "#806040" } }).jpeg().toBuffer(), { flag: "wx" });
      const box = viewport === 1440 ? [0.87, 0, 0.98, 0.08] : [0.4, 0.4, 0.6, 0.6];
      await scenes.insertOne({ _id: id, buyer, created: new Date(), slots: Array.from({ length: count }, () => ({ category: "lamp" as const, attributes: "lamp", box, uncertain: false })) });
      await page.setViewportSize({ width: viewport, height: viewport === 390 ? 844 : 900 });
      await page.goto("/?scene=" + id + "&lang=en");
      const markers = page.locator(".photo.uploaded .source .tag");
      await expect(markers).toHaveCount(count);
      await expect(markers.first()).toBeVisible();
      const geometry = await markers.evaluateAll(elements => {
        const source = elements[0].parentElement!.getBoundingClientRect();
        return elements.map(element => {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2);
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
            contained: rect.left >= source.left - 0.5 && rect.right <= source.right + 0.5 && rect.top >= source.top - 0.5 && rect.bottom <= source.bottom + 0.5,
            hit: hit === element || element.contains(hit), label: element.getAttribute("aria-label") };
        });
      });
      for (const [index, marker] of geometry.entries()) {
        expect(marker.contained).toBe(true);
        expect(marker.hit).toBe(true);
        expect(marker.label).toContain(`${index + 1} Lamp`);
        for (const other of geometry.slice(index + 1)) expect(marker.right <= other.left || other.right <= marker.left || marker.bottom <= other.top || other.bottom <= marker.top).toBe(true);
      }
    }
  } finally {
    await scenes.deleteMany({ _id: { $in: ids }, buyer });
    await Promise.all(ids.map(id => unlink(".photos/" + id).catch(() => undefined)));
  }
});

test("a buyer can remove a mistaken label and rematch with one keyboard action", async ({ page }) => {
  test.setTimeout(60000);
  const { mkdir, writeFile, unlink } = await import("node:fs/promises");
  const sharp = (await import("sharp")).default;
  const scenes = db.collection<import("../lib/model").Scene>("scenes");
  const id = crypto.randomUUID();
  const slots = [
    { category: "lamp" as const, attributes: "Đèn màu cam", box: [0, 0.2, 0.18, 0.6], uncertain: false },
    { category: "stand" as const, attributes: "Giá đỡ điện thoại", box: [0.35, 0.45, 0.5, 0.6], uncertain: true },
    { category: "keyboard" as const, attributes: "Bàn phím trắng", box: [0.33, 0.7, 0.63, 0.9], uncertain: false },
  ];
  await mkdir(".photos", { recursive: true });
  await writeFile(".photos/" + id, await sharp("public/desk.webp").resize(1000).jpeg().toBuffer(), { flag: "wx" });
  try {
    await scenes.insertOne({ _id: id, buyer, created: new Date(), slots });
    await login(page);
    await page.goto("/?scene=" + id + "&theme=light");
    const editor = page.locator(".studio-g-review");
    await expect(editor.getByRole("group", { name: "Món trong ảnh", exact: true })).toBeVisible();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".studio-detection-box")).toHaveCount(3);
    expect(await page.locator(".studio-detection-box").first().evaluate(element => getComputedStyle(element).animationName)).toBe("none");
    const remove = editor.getByRole("button", { name: "Bỏ món 2 · Kệ màn hình" });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await expect(remove).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const chips = await page.locator(".photo.uploaded .tag").evaluateAll(elements => elements.map(element => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      }));
      for (const [index, first] of chips.entries()) for (const second of chips.slice(index + 1)) {
        expect(first.right <= second.left || second.right <= first.left || first.bottom <= second.top || second.bottom <= first.top).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
      if (process.env.ZEN_LABEL_SHOTS) await page.screenshot({
        path: process.env.ZEN_LABEL_SHOTS + "/remove-" + width + ".png", fullPage: true, animations: "disabled",
      });
    }
    await editor.getByRole("textbox").fill("Đèn cam");
    await remove.press("Enter");
    await expect(page.locator(".products .product")).toHaveCount(2, { timeout: 20000 });
    await expect(page.locator(".photo .tag")).toHaveCount(2);
    await expect(page.locator("#offer-0")).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "Đã bỏ nhãn Kệ màn hình. Còn 2 nhãn." })).toHaveCount(1);
    await expect(page.locator(".products")).not.toContainText("Kệ màn hình");
    expect((await scenes.findOne({ _id: id }))?.slots).toEqual([{ ...slots[0], attributes: "Đèn cam" }, slots[2]]);
    await page.goto("/?scene=" + id + "&lang=en");
    await editor.getByRole("button", { name: "Remove item 1 · Lamp" }).click();
    await expect(page.locator(".products .product")).toHaveCount(1, { timeout: 20000 });
    await page.getByRole("button", { name: "Edit labels" }).click();
    await editor.getByRole("button", { name: "Remove item 1 · Keyboard" }).press("Space");
    await expect(page.locator(".photo .tag")).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: "Last label removed. No labels remain on this photo." })).toHaveCount(1);
    await expect(page.locator("[data-zen-buy-set]")).toBeDisabled();
    expect((await scenes.findOne({ _id: id }))?.slots).toEqual([]);
    await page.reload();
    await expect(editor.getByText("No labels left on this photo")).toBeVisible();
  } finally {
    await scenes.deleteOne({ _id: id, buyer });
    await unlink(".photos/" + id);
    await db.collection("aiUsage").deleteMany({ buyer, operation: "correction" });
  }
});

test("native comparison, quantity and checkout submissions work without JavaScript", async ({ browser, baseURL }) => {
  test.setTimeout(60000);
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const id = crypto.randomUUID();
  const session = crypto.randomUUID();
  const item = (await db.collection<Product>("products").findOne({ _id: "P0" }))!;
  const line = { ...item.variants[0], qty: 1, name: item.name, category: item.category, seller: item.seller, image: item.images[0] };
  try {
    await users.insertOne({ _id: id, email: id + "@example.test", role: "buyer",
      session: createHash("sha256").update(session).digest("hex"), expires: new Date(Date.now() + 300000) });
    await context.addCookies([{ url: baseURL!, name: "zen", value: session }]);
    if (process.env.ZEN_CATALOGUE_QA === "1") {
      await page.goto("/products/G0?lang=en");
      await page.locator("#peer").fill("G4");
      await page.getByRole("button", { name: "Compare" }).click();
      await expect(page.locator(".offer-grid article")).toHaveCount(2);
    }
    await carts.insertOne({ _id: id, revision: crypto.randomUUID(), lines: [line] });
    await page.goto("/cart?lang=en");
    await page.getByRole("spinbutton").fill("2");
    await page.getByRole("button", { name: "Update" }).click();
    await expect.poll(async () => (await carts.findOne({ _id: id }))?.lines[0].qty).toBe(2);
    // A stale revision exercises the real native checkout action without creating a hold.
    await page.reload();
    await carts.updateOne({ _id: id }, { $set: { revision: crypto.randomUUID() } });
    await page.getByRole("button", { name: "Reserve this set" }).click();
    await expect(page.locator(".purchase-alert")).toBeVisible();
    await page.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("Your cart is empty")).toBeVisible();
  } finally {
    await carts.deleteOne({ _id: id });
    await users.deleteOne({ _id: id });
    await context.close();
  }
});
