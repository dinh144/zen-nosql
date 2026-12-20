import { test, expect } from "@playwright/test";
import { take } from "./session";

test("pin, budget, inline edit and free-text edit", () => take("03-edits", "buyer", async (page, click, timed) => {
  await expect(page.locator("[data-zen-photo-ready=true]")).toHaveCount(1);
  const sample = page.getByRole("button", { name: "Xem ảnh mẫu" });
  if (await sample.count()) {
    await click(sample);
    await expect(sample).toHaveCount(0);
  }
  const slider = page.getByRole("slider");
  await slider.press("End");
  const headphones = page.getByRole("button", { name: "Ghim Bàn phím", exact: true });
  await click(headphones);
  await slider.press("PageDown");
  await slider.press("End");
  await expect(page.getByRole("button", { name: "Bỏ ghim Bàn phím", exact: true })).toBeVisible();
  await page.waitForTimeout(8500);
  const lamp = page.locator(".product").filter({ hasText: "Đèn bàn Nấm" });
  await click(lamp.getByRole("button", { name: "Tìm món rẻ hơn" }));
  await click(page.locator(".studio-proposal-details > summary"));
  const apply = page.getByRole("button", { name: "Áp dụng thay đổi" });
  const changed = page.getByRole("list", { name: "Món thay đổi" });
  await expect(apply).toBeVisible();
  await expect(changed).toBeVisible();
  await page.waitForTimeout(5000);
  await click(apply);
  await page.waitForTimeout(3000);
  await click(page.getByRole("button", { name: "Hoàn tác" }));
  await page.waitForTimeout(2500);
  await page.locator("#set-edit-text").fill("Thêm cây cảnh và đặt ngân sách 5 triệu đồng.");
  await timed("assistant-preview", async () => {
    await click(page.getByRole("button", { name: "Xem đề xuất" }));
    await expect(apply).toBeVisible({ timeout: 30_000 });
  });
  await page.waitForTimeout(4000);
  await click(apply);
}));
