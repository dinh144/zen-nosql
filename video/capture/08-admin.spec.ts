import { test, expect } from "@playwright/test";
import { take } from "./session";

test("admin order, revenue and AI dashboards", () => take("08-admin", "admin", async (page) => {
  await expect(page.locator(".market")).toBeVisible();
  await expect(page.locator(".market-days > div")).toHaveCount(7);
  await page.waitForTimeout(3500);
  await page.locator(".market-rail").first().evaluate((section) => section.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(3500);
  await page.locator(".market-wrap > section:last-of-type").evaluate((section) => section.scrollIntoView({ block: "center" }));
}));
