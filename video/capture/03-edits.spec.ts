import { test, expect } from "@playwright/test";
import { photo, take } from "./session";

test("pin, budget, inline edit and free-text edit", () => take("03-edits", "buyer", async (page, click, timed) => {
  if (!(await page.getByRole("slider").count())) {
    await photo(page, timed);
    await click(page.getByRole("button", { name: "Lưu và phối" }));
  }
  const slider = page.getByRole("slider");
  await slider.press("End");
  const pin = page.locator(".product[data-pinned=true] .pin").first();
  if (!(await pin.count())) await click(page.locator(".product .pin").first());
  await slider.press("PageDown");
  await slider.press("End");
  await page.waitForTimeout(4500);
  await click(page.getByRole("button", { name: "Tìm món rẻ hơn" }).first());
  const apply = page.getByRole("button", { name: "Áp dụng thay đổi" });
  const changed = page.getByRole("list", { name: "Món thay đổi" });
  await expect(apply).toBeVisible();
  await expect(changed).toBeVisible();
  await page.waitForTimeout(5000);
  await click(apply);
  await expect(changed).toBeVisible();
  await page.waitForTimeout(3000);
  await click(page.getByRole("button", { name: "Hoàn tác" }));
  await page.waitForTimeout(2500);
  await page.getByLabel("Nhờ Zen chỉnh bộ sản phẩm").fill("Đặt ngân sách là 4,5 triệu đồng.");
  await timed("assistant-preview", async () => {
    await click(page.getByRole("button", { name: "Xem đề xuất" }));
    await expect(apply).toBeVisible({ timeout: 30_000 });
  });
  await page.waitForTimeout(4000);
  await click(apply);
}));
