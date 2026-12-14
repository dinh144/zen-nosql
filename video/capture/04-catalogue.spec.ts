import { test, expect } from "@playwright/test";
import { take } from "./session";

test("catalogue answer with evidence", () => take("04-catalogue", "buyer", async (page, click, timed) => {
  await page.getByLabel("Danh mục").selectOption("mouse");
  await page.getByLabel("Câu hỏi").fill("Cho tôi xem giá và mã SKU của chuột trong kết quả tìm kiếm.");
  await timed("catalogue-answer", async () => {
    await click(page.getByRole("button", { name: "Gửi câu hỏi" }));
    await expect(page.getByRole("list", { name: "Nguồn trong danh mục" })).toBeVisible({ timeout: 35_000 });
  });
  await click(page.getByRole("list", { name: "Nguồn trong danh mục" }).getByRole("link").first());
  await expect(page.locator("article:target")).toBeInViewport();
  await page.waitForTimeout(4500);
  await page.getByLabel("Câu hỏi").fill("Chuột có chịu được tải trọng 300 kg không?");
  await timed("insufficient-evidence", async () => {
    await click(page.getByRole("button", { name: "Gửi câu hỏi" }));
    await expect(page.getByRole("status")).toContainText("Không đủ thông tin", { timeout: 35_000 });
  });
}, { catalogue: true }));
