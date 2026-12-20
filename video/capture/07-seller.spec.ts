import { test, expect } from "@playwright/test";
import { take } from "./session";

test("seller catalogue, stock and sales", () => take("07-seller", "seller", async (page, click) => {
  await expect(page.locator(".shop-list").first()).toBeVisible();
  await page.waitForTimeout(4000);
  await click(page.locator(".shop-list summary.shop-trigger").nth(1));
  await page.waitForTimeout(4000);
  await page.goto("/seller/orders?lang=vi&theme=light");
  await expect(page.locator("main")).toBeVisible();
}, { startPath: "/seller/inventory?lang=vi&theme=light" }));
