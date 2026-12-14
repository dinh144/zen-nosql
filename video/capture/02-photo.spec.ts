import { test, expect } from "@playwright/test";
import { photo, take } from "./session";

test("real AI photo labels and recomposition", () => take("02-photo", "buyer", async (page, click, timed) => {
  await photo(page, timed);
  await page.waitForTimeout(5000);
  await page.locator("fieldset textarea").first().fill("orange dome");
  await page.waitForTimeout(4000);
  await timed("hybrid-matching", async () => {
    await click(page.getByRole("button", { name: "Lưu và phối" }));
    await expect(page.getByText("Gợi ý dựa trên mô tả và độ tương đồng")).toBeVisible({ timeout: 35_000 });
  });
}));
