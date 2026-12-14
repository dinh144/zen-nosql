import { test, expect } from "@playwright/test";
import { take } from "./session";

test("local hold and order state", () => take("05-hold", "buyer", async (page, click) => {
  if (!(await page.getByRole("slider").count())) await click(page.getByRole("button", { name: "Xem ảnh mẫu" }));
  await page.getByRole("slider").press("End");
  await click(page.getByRole("button", { name: "Giữ cả bộ" }));
  await expect(page.getByRole("button", { name: "Giữ hàng ngay" })).toBeEnabled();
  await page.waitForTimeout(4000);
  await click(page.getByRole("button", { name: "Giữ hàng ngay" }));
  await expect(page.getByRole("heading", { name: "Đã giữ hàng" })).toBeVisible();
  await page.waitForTimeout(7000);
  await click(page.getByRole("button", { name: "Hủy đơn" }));
  await expect(page.getByRole("heading", { name: "Đã hủy" })).toBeVisible();
}));
