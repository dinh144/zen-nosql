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
