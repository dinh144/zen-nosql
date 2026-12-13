import { test, expect } from "@playwright/test";
import { take } from "./session";

test("guest sample and budget", () => take("01-title", "guest", async (page) => {
  await expect(page.getByRole("slider")).toBeVisible();
  await page.getByRole("slider").press("Home");
  await page.getByRole("slider").press("End");
}));
