import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { AxeBuilder } from "@axe-core/playwright";
import { MongoClient } from "mongodb";
import { db as appDb } from "../lib/db.ts";
import type { Product, Stock } from "../lib/model";

test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");

async function checkViews(page: Page, path: string, name: string) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const theme of ["light", "dark"]) {
      const url = new URL(path, page.url());
      url.searchParams.set("theme", theme);
      await page.goto(url.href);
      await expect(page.locator("main.dir-g")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (name === "catalogue" && width === 390) {
        const first = page.locator(".browse-card").first();
        for (const part of [".browse-heading", ".browse-shop", ".browse-price b"]) {
          await expect(first.locator(part)).toBeInViewport();
        }
        await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).not.toBeInViewport();
      }
      if (name === "compare") {
        const stop = page.locator(".offer-delta a");
        expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(24);
        const prices = page.locator(".offer-grid article strong");
        await expect(prices).toHaveCount(2);
        await expect(prices.last()).toBeInViewport();
        const actions = page.getByRole("link", { name: /^Phối trong Studio · G[04]$/ });
        await expect(actions).toHaveCount(2);
        expect((await actions.nth(0).boundingBox())!.y).toBe((await actions.nth(1).boundingBox())!.y);
        await expect(actions.nth(0)).toHaveAttribute("href", /offer=G0(?:&|$)/);
        await expect(actions.nth(1)).toHaveAttribute("href", /offer=G4(?:&|$)/);
      }
      const violations = (await new AxeBuilder({ page }).analyze()).violations;
      expect(violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
      if (process.env.ZEN_DISCOVERY_SHOTS) {
        await page.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/" + name + "-" + width + "-" + theme + ".png" });
      }
    }
  }
}

test.describe("guest sign-in dialog", () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 800 } });

  for (const path of ["/catalogue", "/products/G0"]) {
    test(`pending sign-in keeps the current dialog on ${path}`, async ({ page }) => {
      await page.goto(path + "?lang=en");
      const trigger = page.getByRole("button", { name: "Sign in", exact: true });
      await trigger.click();
      const modal = page.getByRole("dialog");
      await modal.getByLabel("Email").fill("invalid@example.test");
      await modal.getByLabel("Password").fill("invalid-password");
      const hold = Promise.withResolvers<import("@playwright/test").Route>();
      await page.route(page.url(), hold.resolve, { times: 1 });
      await modal.getByRole("button", { name: "Sign in" }).click();
      const route = await hold.promise;
      try {
        await expect(modal.getByRole("button", { name: "Close" })).toBeDisabled();
        await page.touchscreen.tap(2, 40);
        await page.keyboard.press("Escape");
        await expect(modal).toBeVisible();
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      } finally {
        await route.continue();
      }
      await expect(modal.getByRole("alert")).toBeVisible();
      await expect(modal.getByLabel("Email")).toBeFocused();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await trigger.press("Enter");
      await expect(modal.getByRole("alert")).toHaveCount(0);
    });

    test(`backdrop tap and Escape return focus on ${path}`, async ({ page }) => {
      await page.goto(path + "?lang=vi&theme=light");
      const trigger = page.getByRole("button", { name: "Đăng nhập", exact: true });
      const dialog = page.getByRole("dialog", { name: "Đăng nhập" });
      await trigger.tap();
      await dialog.getByLabel("Email").tap();
      await dialog.tap({ position: { x: 10, y: 40 } });
      await expect(dialog).toBeVisible();
      await page.touchscreen.tap(2, 40);
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(dialog.getByRole("button", { name: "Đóng" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }
});

test("signing in keeps the comparison and the selected catalogue category", async ({ page, email }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const password = crypto.randomUUID();
  const comparison = "/products/G50?with=G50-L&lang=vi&theme=dark";
  await page.goto(comparison);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Mật khẩu").fill(password);
  await dialog.locator("[data-register]").click();
  await dialog.locator("[name=confirmation]").fill(password);
  await dialog.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
  await expect(page).toHaveURL(comparison);
  await expect(page.locator("main h1")).toBeFocused();
  await expect(page.locator(".offer-grid h2")).toHaveText([/ · G50$/, / · G50-L$/]);
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
  const catalogue = "/catalogue?category=stand&lang=en&theme=light";
  await page.goto(catalogue);
  await page.getByRole("button", { name: "Sign in" }).click();
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Password").fill(password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Ask zen" })).toBeVisible();
  await expect(page).toHaveURL(catalogue);
  await expect(page.locator("main h1")).toBeFocused();
});

test("buyers reach chat by keyboard before the catalogue results", async ({ page, email }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("[name=email]").fill(email);
  await dialog.locator("[name=password]").fill(crypto.randomUUID());
  await dialog.locator("[data-register]").click();
  await dialog.locator("[name=confirmation]").fill(await dialog.locator("[name=password]").inputValue());
  await dialog.locator("[value=register]").click();
  await expect(dialog).toBeHidden();
  await page.goto("/catalogue?lang=vi&category=mouse");
  await expect(page.getByText("Chọn ảnh", { exact: true })).toBeVisible();
  const trigger = page.getByRole("button", { name: "Hỏi zen" });
  await expect(trigger).toBeVisible();
  for (let stop = 0; stop < 12; stop++) {
    await page.keyboard.press("Tab");
    if (await trigger.evaluate(button => button === document.activeElement)) break;
    await expect(page.locator(".browse-card:focus")).toHaveCount(0);
  }
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("guest can browse indexed categories and retain language and theme", async ({ page }) => {
  await page.goto("/catalogue?lang=en&theme=dark");
  const categories = page.getByRole("navigation", { name: "Product categories" });
  await categories.getByRole("link", { name: "Mouse" }).press("Enter");
  await expect(page.locator(".browse-card")).toHaveCount(12);
  await expect(categories.getByRole("link", { name: "Mouse" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("main.dir-g")).toHaveAttribute("data-theme", "dark");
  await page.goto("/catalogue?category=bogus");
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.locator(".browse-card")).toHaveCount(0);
  await checkViews(page, "/catalogue", "catalogue");
});

test("product details compare exact SKUs and distinguish a price change from a specification change", async ({ page }) => {
  await page.goto("/catalogue?lang=en&theme=dark");
  const card = page.locator(".browse-card").first();
  const sku = await card.locator(".browse-price small").innerText();
  await expect(card.locator(".browse-shop")).toContainText("Shop · ");
  await card.click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.locator("main h1")).toBeFocused();
  await expect(page).toHaveTitle("Product " + sku + " · zen");
  await expect(page.locator("article h2")).toContainText(sku);
  await expect(page.locator("main.dir-g")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Compare" }).press("Enter");
  await expect(page.locator(".offer-grid article")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Compare offers" })).toBeFocused();
  await expect(page).toHaveTitle("Compare offers " + sku + " · zen");
  await page.getByRole("link", { name: "Light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("main")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".offer-grid article")).toHaveCount(2);
  await page.goto("/products/G0?lang=en&theme=dark");
  await expect(page.getByRole("link", { name: "Use in Studio · G0", exact: true })).toHaveText("Use in Studio");
  await expect(page.locator('#peers option[value="G100"]')).toHaveCount(0);
  await page.getByRole("combobox", { name: /SKU from this category/ }).fill("G100");
  await page.getByRole("button", { name: "Compare" }).click();
  await expect(page.locator(".offer-grid h2")).toHaveText([/ · G0$/, / · G100$/]);
  for (const code of ["G0", "G100"]) {
    const link = page.getByRole("link", { name: "Use in Studio · " + code, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveText("Use in Studio");
  }
  await expect(page.locator("main")).toHaveAttribute("lang", "en");
  await expect(page.locator("main")).toHaveAttribute("data-theme", "dark");
  await page.goto("/products/G50?with=G50-L&lang=en");
  await expect(page.locator(".offer-delta")).toContainText("G50-L costs 50,000 ₫ more");
  await expect(page.getByText("The listed specifications are identical.")).toBeVisible();
  await page.goto("/products/G50?with=G50-L");
  await expect(page.getByText("Không có khác biệt về thông số được ghi nhận.")).toBeVisible();
  await expect(page.getByText("Màu", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Hai mã dùng chung ảnh minh họa.")).toBeVisible();
  await expect(page.locator(".offer-delta")).toContainText("50.000");
  for (const path of ["/products/G0?with=G1", "/products/G0?with=G0", "/products/G0?with=G4&with=G8"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(page.locator(".offer-grid")).toHaveCount(0);
  }
  await page.goto("/products/G100?lang=en");
  const offerName = await page.getByRole("heading", { level: 1 }).innerText();
  await page.getByRole("link", { name: "Use in Studio · G100", exact: true }).click();
  await expect(page).toHaveURL(/offer=G100/);
  await expect(page.locator(".product[data-pinned=true]")).toHaveCount(1);
  await expect(page.locator(".product[data-pinned=true] .name")).toContainText(offerName);
  await checkViews(page, "/products/G0", "product");
  await checkViews(page, "/products/G0?with=G4", "compare");
});

test("catalogue puts buyable variants first and labels sold-out and matching-name cards", async ({ page }) => {
  await using client = await new MongoClient(process.env.MONGODB_URI!).connect();
  const db = client.db(appDb.databaseName);
  const products = db.collection<Product>("products");
  const inventory = db.collection<Stock>("inventory");
  const id = crypto.randomUUID();
  const sku = (suffix: string) => "CAT-" + id.slice(0, 8) + "-" + suffix;
  const name = "Đèn bàn thử " + id.slice(0, 4);
  const fixture: Omit<Product, "_id" | "variants"> = {
    seller: "U1", name, category: "lamp", description: "Catalogue display fixture",
    attributes: { finish: "Vàng bơ Butter yellow", shade: "dome" },
    images: ["/portraits/v1/lamp-butter-yellow-dome.webp"],
  };
  const ids = ["sold-out", "available", "unknown"].map(sku);
  const stockIds = ["sold-out", "cheap", "available"].map(sku);
  try {
    await products.insertMany([
      { ...fixture, _id: ids[0], variants: [{ sku: sku("sold-out"), price: 1000 }] },
      { ...fixture, _id: ids[1], variants: [{ sku: sku("cheap"), price: 2000 }, { sku: sku("available"), price: 4000 }] },
      { ...fixture, _id: ids[2], variants: [{ sku: sku("unknown"), price: 3000 }] },
    ]);
    await inventory.insertMany(stockIds.map(_id => ({ _id, available: _id === sku("available") ? 1 : 0, held: 0 })));
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const theme of ["light", "dark"]) {
        await page.goto("/catalogue?category=lamp&lang=vi&theme=" + theme);
        await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("Khám phá sản phẩm");
        await page.evaluate(() => document.fonts.ready);
        const cards = page.locator(".browse-card").filter({ hasText: name });
        await expect(cards.locator(".browse-price small")).toHaveText(
          [sku("available"), sku("unknown"), sku("sold-out")],
        );
        const buyable = cards.nth(0);
        const soldOut = cards.nth(2);
        await expect(buyable.locator(".browse-price b")).toHaveText("4.000 ₫");
        await expect(buyable.locator(".browse-stock")).toHaveCount(0);
        await expect(cards.nth(1).locator(".browse-stock")).toHaveText("Chưa rõ tồn kho");
        await expect(soldOut.locator(".browse-stock")).toHaveText("Hết hàng");
        await expect(soldOut.locator(".browse-heading strong")).toContainText("Vàng bơ");
        expect(new Set(await cards.locator(".browse-heading strong").allTextContents()).size).toBe(3);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        expect((await new AxeBuilder({ page }).analyze()).violations.map(v => [v.id, v.nodes[0]?.target])).toEqual([]);
        if (process.env.ZEN_DISCOVERY_SHOTS) {
          await page.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/catalogue-stock-" + width + "-" + theme + ".png", fullPage: true });
        }
      }
    }
    await page.goto("/catalogue?category=lamp&lang=en");
    const soldOut = page.locator(".browse-card").filter({ hasText: sku("sold-out") });
    await expect(soldOut.locator(".browse-stock")).toHaveText("Out of stock");
    await soldOut.click();
    await expect(page).toHaveURL(new RegExp("/products/" + sku("sold-out") + "[?]"));
    await expect(page.locator(".offer-grid").getByText("Out of stock", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Use in Studio/ })).toHaveCount(0);
  } finally {
    await Promise.all([
      products.deleteMany({ _id: { $in: ids } }),
      inventory.deleteMany({ _id: { $in: stockIds } }),
    ]);
  }
});

test("a late catalogue chip is visible on direct 390px load without scrolling the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/catalogue?category=mat&lang=en");
  const tabs = page.getByRole("navigation", { name: "Product categories" });
  await expect(tabs.locator("[aria-current=page]")).toHaveText("Mat");
  await expect.poll(() => tabs.evaluate(nav => {
    const tab = nav.querySelector("[aria-current=page]")!.getBoundingClientRect();
    const box = nav.getBoundingClientRect();
    return tab.left >= box.left && tab.right <= box.right;
  })).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
