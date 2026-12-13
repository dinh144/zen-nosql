import { test, expect } from "@playwright/test";
import { take } from "./session";

test("local Stripe test checkout entry", () => take("06-stripe", "buyer", async (page, click) => {
  if (!(await page.getByRole("slider").count())) await click(page.getByRole("button", { name: "Xem ảnh mẫu" }));
  await page.getByRole("slider").press("End");
  await click(page.getByRole("button", { name: "Mua cả bộ" }));
  await expect(page.getByRole("button", { name: "Thanh toán thử" })).toBeVisible();
  // Keep the hosted session URL, billing fields and all account details outside the recording.
}, { stripe: true }));
