import { test, expect } from "@playwright/test";
import { take } from "./session";

test("buyer searches by image without a category filter", () => take("04-image", "buyer", async (page, click) => {
  const section = page.getByRole("region", { name: "Tìm bằng ảnh" });
  await section.scrollIntoViewIfNeeded();
  await section.locator("input[type=file]").setInputFiles("public/item-0.webp");
  await expect(section.locator("select")).toHaveValue("");
  await page.waitForTimeout(3000);
  await click(section.getByRole("button", { name: "Tìm bằng ảnh" }));
  const status = section.getByRole("status");
  await expect(status.getByRole("link").first()).toBeVisible({ timeout: 30000 });
  await expect(status).toContainText(/Còn hàng|Hết hàng|Chưa rõ tồn kho/);
  await page.waitForTimeout(6200);
}, { catalogue: true }));
