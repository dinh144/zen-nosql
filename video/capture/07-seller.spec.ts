import { test, expect } from "@playwright/test";
import { take } from "./session";

test("seller catalogue, stock and sales", () => take("07-seller", "seller", async (page, click) => {
  await expect(page.locator(".shop")).toBeVisible();
  await page.waitForTimeout(4000);
  await click(page.getByLabel("Trang sau"));
  await expect(page.getByText(/^2 \/ /)).toBeVisible();
  await page.waitForTimeout(4000);
  await click(page.getByRole("link", { name: "Đơn hàng" }));
  await expect(page.locator(".shop-list details").first()).toBeInViewport();
}));
