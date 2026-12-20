import { test, expect } from "@playwright/test";
import { photo, take } from "./session";

test("fixture photo labels and recomposition", () => take("02-photo", "buyer", async (page, click, timed) => {
  await photo(page, timed);
  await page.waitForTimeout(5000);
  await page.locator(".studio-g-review textarea").first().fill("orange dome");
  await page.waitForTimeout(4000);
  await timed("hybrid-matching", async () => {
    await click(page.getByRole("button", { name: "Lưu và phối" }));
    await expect(page.getByRole("slider")).toBeVisible({ timeout: 35_000 });
  });
}));
