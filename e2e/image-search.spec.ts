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
  await page.getByRole("link", { name: "Danh mục" }).click();
  const section = page.getByRole("region", { name: "Tìm bằng ảnh" });
  await section.getByLabel(/Ảnh sản phẩm/).setInputFiles({ name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("bad") });
  await section.getByRole("button", { name: "Tìm bằng ảnh" }).focus();
  await page.keyboard.press("Enter");
  await expect(section.getByRole("status")).toContainText("Ảnh không hợp lệ");
  await section.getByLabel(/Ảnh sản phẩm/).setInputFiles("public/item-0.webp");
  await section.getByLabel(/Loại sản phẩm/).selectOption("lamp");
  await section.getByRole("button", { name: "Tìm bằng ảnh" }).focus();
  await page.keyboard.press("Enter");
  await expect(section.getByRole("status").locator("a").first()).toBeVisible();
  expect((await new AxeBuilder({ page }).include("#image-search").analyze()).violations).toEqual([]);
});
