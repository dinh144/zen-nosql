import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { AxeBuilder } from "@axe-core/playwright";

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

test("signing in keeps the comparison and the selected catalogue category", async ({ page, email }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const password = crypto.randomUUID();
  const comparison = "/products/G50?with=G50-L&lang=vi&theme=dark";
  await page.goto(comparison);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Mật khẩu").fill(password);
  await dialog.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
  await expect(page).toHaveURL(comparison);
  await expect(page.locator(".offer-grid h2")).toHaveText([/ · G50$/, / · G50-L$/]);
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
  const catalogue = "/catalogue?category=stand&lang=en&theme=light";
  await page.goto(catalogue);
  await page.getByRole("button", { name: "Sign in" }).click();
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Password").fill(password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveValue("stand");
  await expect(page).toHaveURL(catalogue);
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
  await expect(page.locator(".offer-grid article")).toHaveCount(2);
  await page.goto("/products/G0?lang=en&theme=dark");
  await expect(page.locator('#peers option[value="G100"]')).toHaveCount(0);
  await page.getByRole("combobox", { name: /SKU from this category/ }).fill("G100");
  await page.getByRole("button", { name: "Compare" }).click();
  await expect(page.locator(".offer-grid h2")).toHaveText([/ · G0$/, / · G100$/]);
  await expect(page.getByRole("link", { name: "Use this item in Studio · G0", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Use this item in Studio · G100", exact: true })).toBeVisible();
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
  await page.getByRole("link", { name: "Use this item in Studio · G100" }).click();
  await expect(page).toHaveURL(/offer=G100/);
  await expect(page.locator(".product[data-pinned=true]")).toHaveCount(1);
  await expect(page.locator(".product[data-pinned=true] .name")).toContainText(offerName);
  await checkViews(page, "/products/G0", "product");
  await checkViews(page, "/products/G0?with=G4", "compare");
});
