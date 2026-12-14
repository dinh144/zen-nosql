import { expect, test } from "@playwright/test";

test("inline edits obey the flag and preview a swap before applying with undo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const cheaper = page.getByRole("button", { name: "Tìm món rẻ hơn" });
  if (process.env.ZEN_INLINE_EDITS !== "1") {
    await expect(cheaper).toHaveCount(0);
    return;
  }
  const changed = page.getByRole("list", { name: "Món thay đổi" });
  await expect(changed).toContainText(/Nấm.*790\.000.*Trăng.*250\.000/);
  await page.getByRole("slider").press("End");
  const total = page.locator(".checkout .total strong");
  const before = await total.innerText();
  const pinned = page.locator(".product[data-pinned=true] .name");
  const fixedName = await pinned.innerText();
  await cheaper.first().click();
  await expect(page.getByRole("status").filter({ hasText: "zen đã tìm được món thay thế." })).toBeVisible();
  await expect(total).toHaveText(before);
  await page.getByRole("button", { name: "Áp dụng thay đổi" }).click();
  await expect(total).not.toHaveText(before);
  const swappedCard = page.locator(".product").filter({ hasText: "Đèn bàn Trăng" });
  await expect(swappedCard).toHaveAttribute("data-recently-changed", "true");
  await expect(swappedCard.locator(".offer")).toHaveCSS("opacity", "1");
  await expect(page.locator(".studio-g-applied")).toContainText(/Đã đổi .*Nấm sang .*Trăng · Giảm 540\.000/);
  await expect(pinned).toHaveText(fixedName);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(total).toHaveText(before);
  await expect(page.getByRole("button", { name: "Hoàn tác" })).toHaveCount(0);
});

test("a round trip on the slider cannot restore a superseded swap", async ({ page }) => {
  test.skip(process.env.ZEN_INLINE_EDITS !== "1", "Inline edits disabled");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const slider = page.getByRole("slider");
  const total = page.locator(".checkout .total strong");
  await slider.press("End");
  const original = await total.innerText();
  await page.getByRole("button", { name: "Tìm món rẻ hơn" }).first().click();
  await page.getByRole("button", { name: "Áp dụng thay đổi" }).click();
  await expect(total).not.toHaveText(original);
  await slider.press("ArrowLeft");
  await expect(total).toHaveText(original);
  await slider.press("ArrowRight");
  await expect(total).toHaveText(original);
  await expect(page.getByRole("button", { name: "Hoàn tác" })).toHaveCount(0);
  await expect(page.locator(".studio-budget-feedback")).toContainText("Đã đổi ngân sách, các món vẫn giữ nguyên");
});

test("keyboard focus follows the suggested swap through apply and undo", async ({ page }) => {
  test.skip(process.env.ZEN_INLINE_EDITS !== "1", "Inline edits disabled");
  await page.goto("/");
  await page.getByRole("slider").press("End");
  await page.getByRole("button", { name: "Xem trước thay đổi" }).press("Enter");
  const apply = page.getByRole("button", { name: "Áp dụng thay đổi" });
  await expect(apply).toBeFocused();
  await page.keyboard.press("Enter");
  const undo = page.getByRole("button", { name: "Hoàn tác" });
  await expect(undo).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Đề xuất của zen" })).toBeFocused();
});

test("text edits obey the flag and a five-item proposal can be applied, pinned and undone", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const signIn = page.getByRole("button", { name: "Đăng nhập để nhờ zen chỉnh bộ sản phẩm" });
  if (process.env.ZEN_TEXT_EDITS !== "1") {
    await expect(signIn).toHaveCount(0);
    return;
  }
  await signIn.click();
  await page.locator("[name=email]").fill(crypto.randomUUID() + "@example.test");
  await page.locator("[name=password]").fill(crypto.randomUUID());
  await page.locator("[value=register]").click();
  const request = page.getByRole("textbox", { name: "Nhờ zen chỉnh bộ sản phẩm", exact: true });
  await request.fill("Thêm một cây cảnh vào bộ sản phẩm và đặt ngân sách là 5 triệu đồng.");
  const slider = page.getByRole("slider");
  await expect(slider).toHaveAttribute("aria-valuenow", "4000000");
  const pinned = page.locator(".product[data-pinned=true] .name").first();
  const name = await pinned.innerText();
  await page.getByRole("button", { name: "Xem đề xuất" }).click();
  const apply = page.getByRole("button", { name: "Áp dụng thay đổi" });
  await expect(apply).toBeVisible({ timeout: 20000 });
  await expect(slider).toHaveAttribute("aria-valuenow", "4000000");
  await apply.click();
  await expect(slider).toHaveAttribute("aria-valuenow", "5000000");
  const rail = page.locator(".products .product");
  const markers = page.locator(".photo .tag");
  await expect(rail).toHaveCount(5);
  await expect(markers).toHaveCount(4);
  await page.getByRole("button", { name: "Ẩn nhãn" }).click();
  await expect(markers).toHaveCount(0);
  await page.getByRole("button", { name: "Hiện nhãn" }).click();
  await expect(markers).toHaveCount(4);
  const pin = rail.last().getByRole("button", { name: /Ghim/ });
  await pin.click();
  await expect(rail.last().getByRole("button", { name: /Bỏ ghim/ })).toHaveAttribute("aria-pressed", "true");
  await expect(pinned).toHaveText(name);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(rail).toHaveCount(4);
  await expect(slider).toHaveAttribute("aria-valuenow", "4000000");
  await expect(pinned).toHaveText(name);
});
