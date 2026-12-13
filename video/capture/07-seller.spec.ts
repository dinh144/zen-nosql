import { test, expect } from "@playwright/test";
import { take } from "./session";

test("seller catalogue, stock and sales", () => take("07-seller", "seller", async (page, click) => {
  await expect(page.locator(".seller")).toBeVisible();
  await page.waitForTimeout(4000);
  await click(page.getByLabel("Trang sau"));
  await expect(page.getByText(/^2 \/ /)).toBeVisible();
  await page.waitForTimeout(4000);
  const orders = page.locator("#seller-orders");
  await orders.evaluate((section) => section.scrollIntoView({ block: "start" }));
  await expect(orders.locator(".rank").first()).toBeInViewport();
}));
