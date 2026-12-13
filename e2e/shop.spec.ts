import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
test("Studio supports keyboard, English and dark mode", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByRole("button", { name: "Dark theme" }).click();
  await page.getByRole("slider").press("Home");
  await expect(page.locator(".checkout button")).toBeDisabled();
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
});
test("buy pinned set, reserve and release without Stripe", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("slider").press("Home");
  await expect(page.locator(".checkout button")).toBeDisabled();
  await page.getByRole("slider").press("End");
  await page.getByRole("button", { name: "Mua cả bộ" }).click();
  await page.fill("[name=email]", crypto.randomUUID() + "@example.test");
  await page.fill("[name=password]", crypto.randomUUID());
  await page.click("[value=register]");
  await expect(page.getByText("Thiếu khóa Stripe test")).toBeVisible();
  await page.getByRole("button", { name: "Đặt giữ hàng" }).click();
  await expect(
    page.getByRole("heading", { name: "Đã giữ hàng" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hủy đơn" }).click();
  await expect(page.getByRole("heading", { name: "Đã hủy" })).toBeVisible();
});
