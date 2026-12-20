import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { createHash, randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { db as appDb } from "../lib/db.ts";
import type { Cart, Order, Product, Stock, User } from "../lib/model";

test("one reservation follows the buyer, seller and admin and releases the same stock", async ({ browser, baseURL }) => {
  test.setTimeout(120000);
  const client = new MongoClient(process.env.MONGODB_URI!);
  const db = client.db(appDb.databaseName);
  const users = db.collection<User>("users");
  const sellers = db.collection<{ _id: string; name: string }>("sellers");
  const stock = db.collection<Stock>("inventory");
  const products = db.collection<Product>("products");
  const carts = db.collection<Cart>("carts");
  const orders = db.collection<Order>("orders");
  const id = randomUUID(), reference = "#" + id.slice(0, 8);
  const sku = "DEMO-" + id.slice(0, 8).toUpperCase();
  const accounts = (["buyer", "seller", "admin"] as const).map(role => ({
    role, token: randomUUID(), id: randomUUID(),
  }));
  const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];
  const [buyer, seller] = accounts;
  const line = { sku, seller: seller.id, name: "Đèn bàn minh họa", category: "lamp" as const,
    qty: 1, price: 490000, image: "/portraits/v1/lamp-butter-yellow-dome.webp" };
  const layouts = [[360, 740, "light"], [640, 406, "dark"], [1440, 900, "light"], [1440, 900, "dark"]] as const;
  const shots = process.env.ZEN_RESERVATION_SHOTS;

  async function check(page: Page, name: string, width: number, theme: string) {
    await expect(page.getByRole("main")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(clientWidth).toBe(width);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    expect((await new AxeBuilder({ page }).analyze()).violations.map(v => [v.id, v.nodes[0]?.target])).toEqual([]);
    if (shots) await page.screenshot({ path: shots + "/" + name + "-" + width + "-" + theme + ".png", fullPage: true });
  }

  try {
    await users.insertMany(accounts.map(account => ({
      _id: account.id, email: account.id + "@example.test", role: account.role,
      session: createHash("sha256").update(account.token).digest("hex"), expires: new Date(Date.now() + 300000),
    })));
    await sellers.insertOne({ _id: seller.id, name: "Cửa hàng minh họa" });
    await products.insertOne({ _id: id, seller: seller.id, category: line.category, name: line.name, description: "Reservation demo",
      attributes: { finish: "Vàng bơ Butter yellow", shade: "dome" }, images: [line.image], variants: [{ sku, price: line.price }] });
    await stock.insertOne({ _id: sku, available: 5, held: 0 });
    await carts.insertOne({ _id: buyer.id, revision: id, lines: [line] });

    const pages = [];
    for (const account of accounts) {
      const context = await browser.newContext({ baseURL });
      contexts.push(context);
      await context.addCookies([{ url: baseURL!, name: "zen", value: account.token }]);
      pages.push(await context.newPage());
    }
    const [buyerPage, sellerPage, adminPage] = pages;
    const adminHeld = adminPage.locator(".market-balance h2").last();
    const readHeld = async () => Number((await adminHeld.innerText()).split(" · ").at(-1)?.replace(/\D/g, ""));
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format();
    const adminReport = "/admin?end=" + today;
    await adminPage.goto(adminReport);
    const baseline = await readHeld();
    await sellerPage.goto("/seller/orders");
    const feeds = [sellerPage, adminPage].map(page => page.getByRole("region", { name: "Cập nhật đơn hàng trực tiếp" }));
    for (const feed of feeds) await expect(feed.getByRole("status")).toHaveText("Đang theo dõi đơn hàng");
    await buyerPage.goto("/cart");
    await buyerPage.getByRole("button", { name: "Giữ hàng ngay" }).click();
    await expect(buyerPage).toHaveURL(new RegExp("/orders/" + id));
    for (const feed of feeds) {
      const update = feed.getByRole("listitem").filter({ hasText: reference });
      await expect(update).toContainText(line.name);
      await expect(update).toContainText("Đã giữ hàng");
    }
    expect(await orders.findOne({ _id: id })).toMatchObject({ state: "held", lines: [{ sku, qty: 1 }] });
    expect(await stock.findOne({ _id: sku })).toMatchObject({ available: 4, held: 1 });
    console.log("Reservation", reference, sku, "5/0 → 4/1");

    for (const [width, height, theme] of layouts) {
      for (const page of pages) await page.setViewportSize({ width, height });
      await buyerPage.goto("/orders/" + id + "?theme=" + theme);
      await expect(buyerPage.getByText(reference, { exact: false })).toBeVisible();
      await expect(buyerPage.locator(".purchase-line")).toContainText(sku);
      await check(buyerPage, "01-buyer-held", width, theme);

      await sellerPage.goto("/seller/orders?theme=" + theme);
      await expect(sellerPage.getByText(reference, { exact: true })).toBeVisible();
      await expect(sellerPage.getByText("Đèn bàn · " + sku)).toBeVisible();
      await check(sellerPage, "02-seller-order", width, theme);
      await sellerPage.goto("/seller/inventory?theme=" + theme + "&sku=" + sku);
      await expect(sellerPage.getByText("Có thể bán · 4")).toBeVisible();
      await expect(sellerPage.getByText("Đang giữ · 1")).toBeVisible();
      await check(sellerPage, "03-seller-stock-held", width, theme);

      await adminPage.goto(adminReport + "&theme=" + theme);
      await expect.poll(readHeld).toBe(baseline + 1);
      await expect(adminPage.getByText("Không tính vào doanh thu đã thanh toán")).toBeVisible();
      await adminPage.getByRole("link", { name: "Đến phần kiểm chứng MongoDB" }).press("Enter");
      await expect(adminPage).toHaveURL(/#mongodb-evidence$/);
      await adminPage.getByRole("button", { name: "Chạy kiểm tra" }).click();
      await expect(adminPage.getByText("Đã hoàn tác", { exact: true })).toBeVisible({ timeout: 15000 });
      await check(adminPage, "04-admin-held-and-evidence", width, theme);
    }

    await buyerPage.getByRole("button", { name: "Hủy giữ hàng" }).click();
    await expect(buyerPage.getByRole("status")).toContainText("Đã hủy");
    expect(await orders.findOne({ _id: id })).toMatchObject({ state: "cancelled", lines: [{ sku, qty: 1 }] });
    expect(await stock.findOne({ _id: sku })).toMatchObject({ available: 5, held: 0 });
    for (const [width, height, theme] of layouts) {
      await sellerPage.setViewportSize({ width, height });
      await sellerPage.goto("/seller/inventory?theme=" + theme + "&sku=" + sku);
      await expect(sellerPage.getByText("Có thể bán · 5")).toBeVisible();
      await expect(sellerPage.getByText("Đang giữ · 0")).toBeVisible();
      await check(sellerPage, "05-seller-stock-released", width, theme);
    }
    await adminPage.goto(adminReport);
    await expect.poll(readHeld).toBe(baseline);
    console.log("Released", reference, sku, "4/1 → 5/0", "admin held", baseline + 1, "→", baseline);
  } finally {
    try {
      await Promise.all(contexts.map(context => context.close()));
    } finally {
      try {
        await orders.deleteOne({ _id: id });
        await carts.deleteOne({ _id: buyer.id });
        await stock.deleteOne({ _id: sku });
        await products.deleteOne({ _id: id });
        await sellers.deleteOne({ _id: seller.id });
        await users.deleteMany({ _id: { $in: accounts.map(account => account.id) } });
      } finally {
        await client.close();
      }
    }
  }
});
