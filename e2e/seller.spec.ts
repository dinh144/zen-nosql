import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { createHash } from "node:crypto";
import { client, inventory, orders, products, sellers, users, noVectors } from "../lib/db.ts";

const id = crypto.randomUUID();
const token = crypto.randomUUID();
const sku = "ĐÈN 01+" + id.slice(0, 6).toUpperCase();
const ids = Array.from({ length: 11 }, (_, i) => id + "-" + String(i).padStart(2, "0"));
const skus = ids.map((_, i) => i ? sku + "-" + i : sku);

test.beforeAll(async () => {
  await client.connect();
  await users.insertOne({
    _id: id, email: id + "@example.test", role: "seller",
    session: createHash("sha256").update(token).digest("hex"),
    expires: new Date(Date.now() + 300000),
  });
  await sellers.insertOne({ _id: id, name: "Góc Gỗ" });
  const originals = await products.find({ _id: { $in: ids.map((_, i) => "P" + i) } })
    .sort({ _id: 1 }).project<import("../lib/model").Product>(noVectors).toArray();
  expect(originals).toHaveLength(ids.length);
  await products.insertMany(originals.map((p, i) => ({
    ...p, _id: ids[i], seller: id, variants: [{ sku: skus[i], price: i ? p.variants[0].price : 1000 }],
  })));
  await inventory.insertMany(skus.map((_id, i) => ({ _id, available: 4 + i, held: i ? 0 : 2 })));
});

test.afterAll(async () => {
  await inventory.deleteMany({ _id: { $in: await products.distinct("variants.sku", { seller: id }) } });
  await products.deleteMany({ seller: id });
  await sellers.deleteOne({ _id: id });
  await users.deleteOne({ _id: id });
  await client.close();
});

async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page).toHaveURL(/\/(?:\?.*)?$/);
  await page.context().addCookies([{ url: page.url(), name: "zen", value: token }]);
  await page.goto(path);
}

async function checkViews(page: Page, screen: string, path = "/seller/" + screen) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const theme of ["light", "dark"]) {
      const url = new URL(path, page.url());
      url.searchParams.set("theme", theme);
      await page.goto(url.href);
      await expect(page.locator("main.shop")).toBeVisible();
      await expect(page.locator("main.shop")).toHaveAttribute("data-theme", theme);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const violations = (await new AxeBuilder({ page }).analyze()).violations;
      expect(violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
      if (process.env.ZEN_SELLER_SHOTS) {
        await page.screenshot({ path: process.env.ZEN_SELLER_SHOTS + "/" + screen + "-" + width + "-" + theme + ".png" });
      }
    }
  }
}

test("catalogue and product links preserve a spaced Unicode SKU", async ({ page }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  await page.goto("/catalogue");
  await page.locator(".browse-card").filter({ hasText: sku }).click();
  await expect(page.locator("article h2")).toHaveText(sku);
  await page.getByRole("link", { name: "EN", exact: true }).click();
  await expect(page.locator("article h2")).toHaveText(sku);
  await expect(page.getByText("4 in stock")).toBeVisible();
});

test("an empty inventory page links back to the first page", async ({ page }) => {
  await visit(page, "/seller/inventory?page=3&lang=en&theme=light");
  await expect(page.getByRole("heading", { name: "No products found." })).toBeVisible();
  await page.getByRole("link", { name: "All products" }).press("Enter", { timeout: 5000 });
  await expect(page.getByText("1 / 2")).toBeVisible();
  await expect(page.locator("main.shop")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("heading", { name: "Inventory" })).toBeVisible();
});

test("shop owner can find a SKU and change only its available count", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, "/seller/inventory?theme=dark");
  const product = page.locator(".shop-trigger").first();
  await expect(product).toBeInViewport();
  await product.press("Enter");
  await expect(page.getByRole("spinbutton")).toHaveCount(0);
  await product.press("Space");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("spinbutton")).toBeFocused();
  const toggle = page.getByRole("button", { name: "Bật/tắt thanh điều hướng" });
  await expect(toggle).toHaveAttribute("aria-haspopup", "dialog");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("link", { name: "Kho hàng" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await page.getByRole("link", { name: "Trang sau" }).click();
  await expect(page.getByText("2 / 2")).toBeVisible();
  await page.getByRole("textbox").fill(sku);
  await page.getByRole("button", { name: "Tìm mã" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("sku")).toBe(sku);
  await expect(page.locator(".shop-list [data-slot=accordion-item]")).toHaveCount(1);
  await page.getByRole("spinbutton").fill("8");
  await page.getByRole("button", { name: "Lưu số lượng" }).press("Enter");
  await expect(page.getByText("Đã lưu số lượng có thể bán.")).toBeVisible();
  await expect(page.getByRole("spinbutton")).toHaveValue("8");
  const saved = page.locator(".shop-feedback[role=status]");
  await expect(saved).toHaveCount(1);
  await expect(saved.locator("svg")).toHaveAttribute("aria-hidden", "true");
  await expect(saved.locator("path")).toHaveAttribute("stroke-dasharray", "1 0");
  await page.getByRole("button", { name: "Lưu số lượng" }).click();
  await expect(page.locator(".shop-edit").getByRole("alert")).toContainText("Nhập số nguyên mới");
  await expect(page.locator(".shop-feedback")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.getByRole("spinbutton").fill("9");
  await page.getByRole("button", { name: "Lưu số lượng" }).press("Enter");
  await expect(page.locator(".shop-feedback svg")).toHaveClass(/lucide-check/);
  await expect(page).toHaveTitle(/Kho hàng/);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  expect(await inventory.findOne({ _id: sku })).toMatchObject({ available: 9, held: 2 });
  await toggle.click();
  await page.getByRole("link", { name: "EN", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Inventory" })).toBeVisible();
  await checkViews(page, "inventory");
  await page.getByRole("textbox", { name: "Mã sản phẩm" }).fill("no-matching-sku");
  await page.getByRole("button", { name: "Tìm mã" }).click();
  await expect(page.getByRole("link", { name: "Xóa bộ lọc" })).toBeVisible();
  await checkViews(page, "inventory-empty", "/seller/inventory?sku=no-matching-sku");
});

test("shop owner can add, edit and delete a product", async ({ page }) => {
  await visit(page, "/seller/inventory?theme=light");
  await page.getByText("Thêm sản phẩm", { exact: true }).click();
  const add = page.locator(".product-add");
  await add.getByLabel("Mẫu").selectOption("/portraits/v1/mouse-graphite-claw.webp");
  await add.getByLabel("Tên sản phẩm").fill("Chuột thử nghiệm");
  await add.getByLabel("Giá (₫)").fill("99000");
  await add.getByLabel("Số lượng", { exact: true }).fill("5");
  await add.getByRole("button", { name: "Thêm vào kho" }).click();
  await page.getByRole("link", { name: /^Xem N/ }).click();
  const row = page.locator(".shop-list [data-slot=accordion-item]");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Chuột thử nghiệm");
  await page.getByText("Sửa hoặc xóa sản phẩm").click();
  await row.getByLabel("Tên sản phẩm").fill("Chuột đã sửa");
  await row.getByLabel("Giá (₫)").fill("89000");
  await row.getByRole("button", { name: "Lưu sản phẩm" }).click();
  await expect(page.getByText("Đã lưu sản phẩm.")).toBeVisible();
  await expect(row.locator(".shop-trigger")).toContainText("89.000");
  await expect(row.locator(".shop-trigger")).toContainText("Chuột đã sửa");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await new AxeBuilder({ page }).analyze()).violations.map(v => [v.id, v.nodes[0]?.target])).toEqual([]);
    if (process.env.ZEN_SELLER_SHOTS) await page.screenshot({ path: process.env.ZEN_SELLER_SHOTS + "/product-crud-" + width + ".png", fullPage: true });
  }
  const code = new URL(page.url()).searchParams.get("sku")!;
  await row.getByRole("button", { name: "Xóa sản phẩm" }).click();
  expect(await products.countDocuments({ _id: code })).toBe(1);
  await row.getByRole("checkbox").check();
  await row.getByRole("button", { name: "Xóa sản phẩm" }).click();
  await expect(page.getByRole("heading", { name: "Không tìm thấy sản phẩm." })).toBeVisible();
  expect(await products.countDocuments({ _id: code })).toBe(0);
  expect(await inventory.countDocuments({ _id: code })).toBe(0);
});

test("orders show this shop’s subtotal and omit private fields even in the response", async ({ page }) => {
  const line = {
    seller: id, sku, name: "Cam", category: "lamp" as const, qty: 2, price: 260000, image: "/item-0.webp",
  };
  const foreign = crypto.randomUUID();
  const buyer = crypto.randomUUID();
  const provider = crypto.randomUUID();
  const orderIds = Array.from({ length: 11 }, () => crypto.randomUUID());
  try {
    await orders.insertMany(orderIds.map((_id, i) => ({
      _id, created: new Date(Date.now() - i * 3600000), buyer,
      state: i % 2 ? "expired" : "cancelled", stripeSession: provider,
      lines: [{ ...line, qty: i + 2 }, { ...line, seller: foreign, sku: foreign }],
      total: (i + 4) * line.price,
    })));
    await visit(page, "/seller/inventory?theme=light");
    await page.getByRole("link", { name: "Đơn hàng" }).click();
    await expect(page.getByRole("heading", { name: "Đơn hàng", level: 1 })).toBeVisible();
    await expect(page.locator(".orders-list summary").first()).toBeInViewport();
    await expect(page.getByRole("region", { name: "Cập nhật đơn hàng trực tiếp" })).toBeVisible();
    await page.locator(".orders-list summary").first().press("Space");
    await expect(page.getByRole("table", { name: "Món trong đơn" })).toHaveCount(0);
    await expect(page.locator(".shop-trigger").first()).toContainText("520.000");
    await page.locator(".shop-trigger").nth(1).press("Enter");
    await expect(page.locator(".shop-list [data-slot=accordion-item]").nth(1).getByRole("table")).toContainText(sku);
    const oldest = orderIds.at(-1)!;
    await expect(page.locator(".shop-list [data-slot=accordion-item]")).toHaveCount(10);
    await page.getByRole("link", { name: "Đơn cũ hơn" }).click();
    await expect(page.locator(".shop-list [data-slot=accordion-item]")).toHaveCount(1);
    await expect(page.locator(".shop-list")).toContainText("#" + oldest.slice(0, 8));
    await page.getByRole("search").getByRole("textbox").fill(oldest);
    await page.getByRole("button", { name: "Tìm đơn" }).click();
    await expect(page).toHaveURL(new RegExp("receipt=" + oldest));
    await expect(page.locator(".shop-list")).toContainText("#" + oldest.slice(0, 8));
    const html = await (await page.reload())!.text();
    for (const secret of [foreign, buyer, provider]) expect(html).not.toContain(secret);
    if (await page.getByRole("button", { name: "Bật/tắt thanh điều hướng" }).getAttribute("aria-haspopup") === "dialog") {
      await page.getByRole("button", { name: "Bật/tắt thanh điều hướng" }).click();
    }
    await page.getByRole("link", { name: "EN", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
    await checkViews(page, "seller-orders-vi", "/seller/orders?lang=vi&receipt=" + oldest);
    await checkViews(page, "seller-orders-en", "/seller/orders?lang=en&receipt=" + oldest);
  } finally {
    await orders.deleteMany({ _id: { $in: orderIds } });
  }
});

test("mobile seller can edit a second row and sign out without scripts", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await visit(page, "/seller/inventory?lang=en&theme=dark");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav.getByRole("link", { name: "Inventory" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "VI", exact: true })).toBeVisible();
    const second = page.locator(".shop-list [data-slot=accordion-item]").nth(1);
    await second.locator(".shop-trigger").press("Enter");
    const count = second.getByRole("spinbutton");
    await expect(count).toBeVisible();
    await count.fill("13");
    await second.getByRole("button", { name: "Save stock" }).click();
    await expect.poll(async () => (await inventory.findOne({ _id: skus[1] }))?.available).toBe(13);
    await nav.getByRole("link", { name: "Orders" }).click();
    await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
    await nav.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/(?:\?.*)?$/);
  } finally {
    await context.close();
  }
});
