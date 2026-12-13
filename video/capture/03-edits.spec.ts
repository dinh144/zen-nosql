import { test, expect } from "@playwright/test";
import { photo, take } from "./session";

test("pin, budget, inline edit and free-text edit", () => take("03-edits", "buyer", async (page, click, timed) => {
  if (!(await page.getByRole("slider").count())) {
    await photo(page, timed);
    await click(page.locator(".board .buy"));
  }
  const slider = page.getByRole("slider");
  await slider.press("End");
  const pin = page.locator(".pin").first();
  if (await pin.getAttribute("aria-pressed") !== "true") await click(pin);
  await slider.press("PageDown");
  await slider.press("End");
  await page.waitForTimeout(4500);
  await click(page.getByRole("button", { name: "Tìm món rẻ hơn" }).first());
  const apply = page.getByRole("button", { name: "Áp dụng thay đổi" });
  await expect(apply).toBeVisible();
  await page.waitForTimeout(5000);
  await click(apply);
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
