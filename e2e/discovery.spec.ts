import { test, expect, type Page } from "@playwright/test";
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
      const violations = (await new AxeBuilder({ page }).analyze()).violations;
      expect(violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
      if (process.env.ZEN_DISCOVERY_SHOTS) {
        await page.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/" + name + "-" + width + "-" + theme + ".png" });
      }
    }
  }
}

test("guest can browse indexed categories and retain language and theme", async ({ page }) => {
  await page.goto("/catalogue?lang=en&theme=dark");
  const categories = page.getByRole("navigation", { name: "Product categories" });
  await categories.getByRole("link", { name: "Mouse" }).press("Enter");
  await expect(page.locator(".browse-card")).toHaveCount(12);
  await expect(categories.getByRole("link", { name: "Mouse" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("main.dir-g")).toHaveAttribute("data-theme", "dark");
  expect((await page.request.get("/catalogue?category=bogus")).status()).toBe(404);
  await checkViews(page, "/catalogue", "catalogue");
});
