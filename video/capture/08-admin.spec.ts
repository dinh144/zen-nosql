import { test, expect } from "@playwright/test";
import { take } from "./session";

test("admin order, revenue and AI dashboards", () => take("08-admin", "admin", async (page) => {
  await expect(page.locator(".admin")).toBeVisible();
  await expect(page.locator(".day")).toHaveCount(7);
  await page.waitForTimeout(3500);
  await page.locator(".revenue").evaluate((section) => section.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(3500);
  await page.locator(".usage").evaluate((section) => section.scrollIntoView({ block: "center" }));
}));
