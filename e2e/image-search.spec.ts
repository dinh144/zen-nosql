import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("buyer searches images with keyboard and receives accessible results", async ({ page, email }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", crypto.randomUUID());
  await page.click("[value=register]");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.goto("/catalogue?lang=en&theme=dark");
  const section = page.getByRole("region", { name: "Search by image" });
  await section.getByLabel(/Product image/).setInputFiles({ name: "large.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(7 * 1024 * 1024) });
  await section.getByLabel(/Product image/).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(section.getByRole("status")).toContainText("invalid or exceeds");
  expect((await new AxeBuilder({ page }).include("#image-search").analyze()).violations).toEqual([]);
  await section.getByLabel(/Product image/).setInputFiles({ name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("bad") });
  await section.getByRole("button", { name: "Search by image" }).focus();
  await page.keyboard.press("Enter");
  await expect(section.getByRole("status")).toContainText("invalid or exceeds");
  await section.getByLabel(/Product image/).setInputFiles("public/item-0.webp");
  await section.getByLabel(/Product category/).focus();
  await page.keyboard.press("l");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  if (process.env.BASELINE_VECTOR) {
    const result = section.getByRole("status").locator("a").first();
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute("href", /lang=en&theme=dark/);
    expect((await new AxeBuilder({ page }).include("#image-search").analyze()).violations).toEqual([]);
    await result.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/products\/.*lang=en&theme=dark/);
    return;
  }
  await expect(section.getByRole("status")).toContainText("Search is unavailable");
  expect((await new AxeBuilder({ page }).include("#image-search").analyze()).violations).toEqual([]);
});
