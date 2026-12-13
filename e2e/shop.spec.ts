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
  await page.getByRole("button", { name: "Giữ cả bộ" }).click();
  await page.fill("[name=email]", crypto.randomUUID() + "@example.test");
  await page.fill("[name=password]", crypto.randomUUID());
  await page.click("[value=register]");
  await expect(page.getByText(/Giữ nguyên giá và tồn kho trong 45 phút/)).toBeVisible();
  await page.getByRole("button", { name: "Đặt giữ hàng" }).click();
  await expect(
    page.getByRole("heading", { name: "Đã giữ hàng" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hủy đơn" }).click();
  await expect(page.getByRole("heading", { name: "Đã hủy" })).toBeVisible();
});
for (const [user, selector, password] of [
  ["u1", ".seller", process.env.SEED_SELLER_PASSWORD],
  ["u0", ".admin", process.env.SEED_ADMIN_PASSWORD],
] as const) {
  test(user + " sees the right report in both languages", async ({ page }) => {
    test.skip(!password, "Demo account disabled");
    await page.goto("/");
    await page.click(".tools .icon:nth-child(2)");
    await page.fill("[name=email]", user + "@zen.example");
    await page.fill("[name=password]", password!);
    await page.click("[value=login]");
    await expect(page.locator(selector)).toBeVisible();
    await expect(page.locator(".checkout")).toHaveCount(0);
    if (user === "u1") {
      await page.getByLabel("Trang sau").click();
      await expect(page.getByText(/^2 \/ /)).toBeVisible();
    } else await expect(page.locator(".day")).toHaveCount(7);
    await page.getByText("EN", { exact: true }).click();
    await page.getByLabel("Dark theme").click();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    expect(
      (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
    ).toEqual([]);
  });
}
test("live photo to hybrid set and stock reservation", async ({ page }) => {
  test.skip(
    process.env.LIVE_PHOTO !== "1",
    "Requires external vision and embedding calls",
  );
  test.setTimeout(100000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.fill("[name=email]", crypto.randomUUID() + "@example.test");
  await page.fill("[name=password]", crypto.randomUUID());
  await page.click("[value=register]");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.locator("input[type=file]").setInputFiles("public/desk.webp");
  await page.locator("fieldset").first().waitFor({ timeout: 50000 });
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
  await page.locator("fieldset textarea").first().fill("orange dome");
  await page.getByRole("button", { name: "Lưu và phối" }).click();
  await expect(page.getByText("Gợi ý dựa trên mô tả và độ tương đồng")).toBeVisible({
    timeout: 30000,
  });
  await page.locator(".pin").first().click();
  const name = await page.locator(".offer .name").first().innerText();
  const slider = page.getByRole("slider");
  await slider.press("Home");
  await slider.press("PageUp");
  await expect(slider).toHaveAttribute("aria-valuenow", "1500000");
  for (let i = 0; i < 5; i++) await slider.press("PageUp");
  await expect(page.locator(".offer .name").first()).toHaveText(name, { useInnerText: true });
  if (await page.locator(".checkout .buy").isDisabled())
    await slider.press("End");
  await page.mouse.move(0, 0);
  await page.waitForTimeout(350);
  await page.screenshot({ path: "test-results/core.png", fullPage: true });
  await page.getByText("Giữ cả bộ").click();
  await page.getByText("Đặt giữ hàng").click();
  await expect(page.getByText("Đã giữ hàng")).toBeVisible();
  await page.screenshot({ path: "test-results/reserved.png", fullPage: true });
  await page.getByRole("button", { name: "Hủy đơn" }).click();
  await expect(page.getByText("Đã hủy")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/phone.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuenow", "12000000");
  await page.getByRole("button", { name: "Xem ảnh mẫu" }).click();
  await expect(slider).toHaveAttribute("aria-valuenow", "5000000");
  await expect(page.locator(".budget strong").first()).toHaveText("5.000.000 ₫");
  await expect(page.locator(".studio-budget-feedback span")).toHaveCount(0);
});
