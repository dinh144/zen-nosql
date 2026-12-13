import { expect, test } from "@playwright/test";

test("inline edits obey the flag and preview a swap before applying with undo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const cheaper = page.getByRole("button", { name: "Tìm món rẻ hơn" });
  if (process.env.ZEN_INLINE_EDITS !== "1") {
    await expect(cheaper).toHaveCount(0);
    return;
  }
  await page.getByRole("slider").press("End");
  const total = page.locator(".checkout .total strong");
  const before = await total.innerText();
  const pinned = page.locator(".product[data-pinned=true] .name");
  const fixedName = await pinned.innerText();
  await cheaper.first().click();
  await expect(page.getByRole("status").filter({ hasText: "Zen tìm được một món thay thế." })).toBeVisible();
  await expect(total).toHaveText(before);
  await page.getByRole("button", { name: "Áp dụng thay đổi" }).click();
  await expect(total).not.toHaveText(before);
  await expect(pinned).toHaveText(fixedName);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(total).toHaveText(before);
  await expect(page.getByRole("button", { name: "Hoàn tác" })).toHaveCount(0);
});
