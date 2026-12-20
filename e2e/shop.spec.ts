import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { createHash } from "node:crypto";
import { client, users, scenes } from "../lib/db.ts";
import { AxeBuilder } from "@axe-core/playwright";

const phoneViews = [[360, "light"], [360, "dark"], [390, "light"], [390, "dark"]] as const;

async function expectPhotoBelowHeading(page: Page, photo: string, width: number) {
  const header = page.locator(".studio-g > header");
  const title = page.getByRole("heading", { level: 1 });
  const image = page.locator(photo);
  const markers = page.locator(".photo .tag");
  await expect(image).toBeVisible();
  await expect(markers.first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const [headerBox, titleBox, photoBox] = await Promise.all([header.boundingBox(), title.boundingBox(), image.boundingBox()]);
  expect(headerBox!.y + headerBox!.height).toBeLessThanOrEqual(titleBox!.y);
  expect(titleBox!.y + titleBox!.height).toBeLessThanOrEqual(photoBox!.y);
  for (const marker of await markers.all()) {
    const box = (await marker.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(photoBox!.y);
    expect(box.y + box.height).toBeLessThanOrEqual(photoBox!.y + photoBox!.height);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.target])).toEqual([]);
}

for (const width of [900, 901]) {
  test(`sample Studio and heading fit the viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?studio=1");
    await expect(page.locator("[data-zen-photo-ready]")).toHaveAttribute("data-zen-photo-ready", "true");
    await page.evaluate(() => document.fonts.ready);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
    const box = (await heading.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test("phone sample keeps the header and title clear of the photo markers", async ({ page }) => {
  for (const [width, theme] of phoneViews) {
    await page.setViewportSize({ width, height: width === 360 ? 740 : 844 });
    await page.goto("/?studio=1&theme=" + theme);
    await expect(page.locator(".photo .tag")).toHaveCount(4);
    await expectPhotoBelowHeading(page, ".studio-g-sample-photo .desk", width);
    const boxes = await page.locator(".photo .tag").evaluateAll(markers => markers.map(marker => {
      const { left, right, top, bottom } = marker.getBoundingClientRect();
      return { left, right, top, bottom };
    }));
    for (const [index, marker] of boxes.entries()) {
      expect(marker.right - marker.left).toBeGreaterThanOrEqual(24);
      expect(marker.bottom - marker.top).toBeGreaterThanOrEqual(24);
      for (const other of boxes.slice(index + 1)) {
        expect(marker.right <= other.left || other.right <= marker.left ||
          marker.bottom <= other.top || other.bottom <= marker.top,
          `${width}px ${theme}: markers ${JSON.stringify([marker, other])}`).toBe(true);
      }
    }
    if (process.env.ZEN_DISCOVERY_SHOTS) await page.screenshot({
      path: process.env.ZEN_DISCOVERY_SHOTS + "/studio-" + width + "-" + theme + ".png",
    });
  }
});

test("phone shoppers can review the savings and see every item before adding the set", async ({ page }) => {
  test.skip(process.env.ZEN_INLINE_EDITS !== "1", "Inline edits disabled");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?studio=1");
  const suggestion = page.getByRole("region", { name: "Phương án tiết kiệm" });
  await expect(suggestion).toHaveCount(0);
  await page.getByRole("button", { name: "Xem phương án tiết kiệm" }).click();
  await expect(suggestion).toContainText("Tiết kiệm 540.000");
  await expect(suggestion).toContainText("Tổng mới 3.180.000");
  await expect(page.locator(".checkout .total")).toContainText("3.720.000");
  const checkout = await page.locator(".checkout").boundingBox();
  const prices = await page.locator(".products .offer b").all();
  for (const price of prices.slice(0, 2)) {
    const box = await price.boundingBox();
    expect(box!.y + box!.height).toBeLessThan(Math.min(checkout!.y, 844));
  }
  await expect(page.getByText("1–2 / 4")).toBeVisible();
  await page.getByRole("button", { name: "Món tiếp theo" }).click();
  await expect(page.getByText("3–4 / 4")).toBeVisible();
  await page.getByRole("button", { name: "Xem đủ 4 món" }).click();
  const details = page.getByRole("dialog", { name: "Bộ sản phẩm · 4 món" });
  await expect(details.getByRole("listitem")).toHaveCount(4);
  await expect(details).toContainText("3.720.000");
});

for (const viewport of [{ width: 1200, height: 900 }, { width: 844, height: 390 }]) {
  test(`sample markers can be tabbed to and clicked at ${viewport.width} × ${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/?studio=1");
    const markers = page.locator(".photo .tag");
    const labels = page.getByRole("button", { name: "Ẩn nhãn" });
    await labels.focus();
    for (const marker of await markers.all()) {
      await page.keyboard.press("Tab");
      await expect(marker).toBeFocused();
    }
    await expect(markers).toHaveCount(4);
    const boxes = await Promise.all((await markers.all()).map(async (marker) => (await marker.boundingBox())!));
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      }
      const marker = markers.nth(i);
      const pressed = await marker.getAttribute("aria-pressed");
      await marker.click();
      await expect(marker).toHaveAttribute("aria-pressed", pressed === "true" ? "false" : "true");
    }
  });
}

test("Studio supports keyboard, English and dark mode", async ({ page }) => {
  await page.goto("/?studio=1");
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByRole("button", { name: "Dark theme" }).click();
  if (process.env.ZEN_CATALOGUE_QA === "1") {
    await expect(page.getByRole("button", { name: "Ask zen", exact: true })).toHaveCSS("transition-property", /^(transform|translate|scale|rotate|,| )+$/);
  }
  await page.getByRole("slider").press("Home");
  await expect(page.locator("[data-zen-buy-set]")).toBeDisabled();
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map(violation => ({
      id: violation.id,
      nodes: violation.nodes.map(node => [node.target, node.failureSummary]),
    })),
  ).toEqual([]);
});
test("buy pinned set, reserve and release without Stripe", async ({ page, email }) => {
  await page.goto("/?studio=1");
  await page.getByRole("slider").press("Home");
  await expect(page.locator("[data-zen-buy-set]")).toBeDisabled();
  await page.getByRole("slider").press("End");
  await page.getByRole("button", { name: "Giỏ hàng", exact: true }).click();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", crypto.randomUUID());
  await page.locator("[data-register]").click();
  await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
  await page.click("[value=register]");
  const emptyCart = page.getByRole("dialog", { name: "Giỏ hàng" });
  await expect(emptyCart).toContainText("Đề xuất hiện tại của Studio");
  await emptyCart.getByRole("button", { name: "Thêm cả bộ vào giỏ" }).click();
  await expect(page.getByText(/Giữ hàng trong 45 phút với giá này/)).toBeVisible();
  const openCart = emptyCart.getByRole("link", { name: "Mở giỏ hàng" });
  await expect(openCart).toBeInViewport();
  await expect(openCart).toHaveCSS("color", "rgb(54, 48, 23)");
  await expect(emptyCart.getByText("Bạn có thể sửa số lượng hoặc bỏ món trong giỏ.")).toBeVisible();
  const gate = Promise.withResolvers<void>();
  await page.route("**/*", async route => {
    if (route.request().headers()["next-action"]) await gate.promise;
    await route.continue();
  });
  try {
    await page.getByRole("button", { name: "Giữ hàng ngay" }).click();
    await expect(emptyCart.getByRole("status")).toContainText("Đang kiểm tra");
    await page.mouse.click(5, 5);
    await expect(emptyCart).toBeVisible();
    await expect(emptyCart.getByRole("status")).toContainText("Đang kiểm tra");
  } finally {
    gate.resolve();
  }
  await expect(
    page.getByRole("heading", { name: "Đã giữ hàng" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hủy đơn" }).click();
  await expect(page.getByRole("heading", { name: "Đã hủy" })).toBeVisible();
});
for (const [user, selector, password] of [
  ["u1", ".shop", process.env.SEED_SELLER_PASSWORD],
  ["u0", ".market", process.env.SEED_ADMIN_PASSWORD],
] as const) {
  test(user + " sees the right report in both languages", async ({ page }) => {
    test.skip(!password, "Demo account disabled");
    await using connection = await client.connect();
    const _id = user.toUpperCase();
    const prior = await users.findOne({ _id }, { projection: { session: 1, expires: 1 } });
    try {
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
      } else {
        await expect(page.locator(".market-sales-chart .recharts-label-list text")).toHaveCount(7);
        await page.getByText("Xem bảng số liệu theo ngày", { exact: true }).click();
        const figures = page.getByRole("table", { name: "Đơn đã thanh toán theo ngày" });
        await expect(figures).toBeVisible();
        await expect(figures.locator("tbody tr")).toHaveCount(7);
      }
      await page.getByRole("link", { name: "EN", exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      const theme = page.getByRole("link", { name: /^(Dark|Light) theme$/ });
      const targetTheme = (await theme.getAttribute("aria-label")) === "Dark theme" ? "dark" : "light";
      await theme.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", targetTheme);
      await expect(page).toHaveURL(new RegExp("[?&]theme=" + targetTheme + "(?:&|$)"));
      await page.setViewportSize({ width: 390, height: 844 });
      // Load the chosen palette directly so axe does not sample interpolated colors.
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-theme", targetTheme);
      await expect(page.locator(selector)).toBeVisible();
      if (user === "u0") {
        await page.getByText("View daily figures", { exact: true }).click();
        await expect(page.getByRole("table", { name: "Paid orders by day" })).toBeVisible();
      }
      await expect(page.locator(".zen-role-toggle")).toHaveAttribute("aria-haspopup", "dialog");
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes.map(node => node.target)])).toEqual([]);
    } finally {
      // Only restore the session if this browser still owns it.
      const cookie = (await page.context().cookies()).find(c => c.name === "zen");
      if (cookie && prior) {
        const session = createHash("sha256").update(cookie.value).digest("hex");
        await users.updateOne({ _id, session }, prior.session && prior.expires
          ? { $set: { session: prior.session, expires: prior.expires } }
          : { $unset: { session: "", expires: "" } });
      }
    }
  });
}
test("live photo to hybrid set and stock reservation", async ({ page, email }) => {
  test.skip(
    process.env.LIVE_PHOTO !== "1" || process.env.ZEN_E2E_FIXTURE_HAIKU === "1",
    "Requires external vision and embedding calls",
  );
  test.setTimeout(100000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?studio=1");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", crypto.randomUUID());
  await page.locator("[data-register]").click();
  await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
  await page.click("[value=register]");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.locator("input[type=file]").setInputFiles("public/desk.webp");
  await page.locator("fieldset").first().waitFor({ timeout: 50000 });
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
  await page.locator("fieldset textarea").first().fill("orange dome");
  await page.getByRole("button", { name: "Lưu và phối" }).click();
  await expect(page.getByText("Gợi ý dựa trên từ khóa và ý nghĩa của mô tả")).toBeVisible({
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
  await page.getByText("Thêm cả bộ vào giỏ").click();
  await page.getByText("Giữ hàng ngay").click();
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

test("failed photo matching preserves edited labels and offers retry and sample recovery", async ({ page, email }) => {
  test.skip(process.env.ZEN_E2E_FIXTURE_HAIKU !== "1", "Requires local photo and search fixtures");
  test.setTimeout(60000);
  await page.setViewportSize({ width: 390, height: 844 });
  const id = crypto.randomUUID(), token = crypto.randomUUID();
  await users.insertOne({ _id: id, role: "buyer", email,
    session: createHash("sha256").update(token).digest("hex"), expires: new Date(Date.now() + 300000) });
  await page.goto("/");
  await page.context().addCookies([{ url: page.url(), name: "zen", value: token }]);
  for (const [width, theme] of [...phoneViews, [1440, "light"], [1440, "dark"]] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/?theme=" + theme);
    await expect(page.getByRole("button", { name: "Tài khoản", exact: true })).toBeVisible();
    await expect(page.locator("[data-zen-photo-ready]")).toHaveAttribute("data-zen-photo-ready", "true");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Tải ảnh của bạn", exact: true }).click();
    await (await chooser).setFiles({ name: "desk.webp", mimeType: "image/webp",
      buffer: await import("node:fs/promises").then(fs => fs.readFile("public/desk.webp")) });
    const editor = page.locator(".studio-g-review");
    const description = editor.getByRole("textbox", { name: "Mô tả" });
    await expect(page.getByRole("link", { name: "Kiểm tra nhãn" })).toBeVisible();
    if (width <= 390) await expectPhotoBelowHeading(page, ".photo .source > img", width);
    if (process.env.ZEN_DISCOVERY_SHOTS) await page.screenshot({
      path: process.env.ZEN_DISCOVERY_SHOTS + "/upload-" + width + "-" + theme + ".png",
    });
    await description.fill("fixture search outage");
    await editor.getByRole("button", { name: "Lưu và phối" }).click();
    await expect(editor.getByRole("alert")).toContainText("Nhãn đã lưu");
    await expect(description).toHaveValue("fixture search outage");
    await expect(editor.getByRole("button", { name: "Thử lại" })).toBeVisible();
    await editor.getByRole("alert").scrollIntoViewIfNeeded();
    const violations = (await new AxeBuilder({ page }).analyze()).violations;
    expect(violations.map(violation => [violation.id, violation.nodes[0]?.target])).toEqual([]);
    if (process.env.ZEN_DISCOVERY_SHOTS) await page.screenshot({
      path: process.env.ZEN_DISCOVERY_SHOTS + "/search-recovery-" + width + "-" + theme + ".png",
    });
    await editor.getByRole("button", { name: "Phối với ảnh mẫu" }).click();
    await expect(editor).toHaveCount(0);
    await expect(page.locator(".products .product")).toHaveCount(4);
  }
});

test("Studio and the document share the system theme and remember a manual choice", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/?studio=1&lang=en");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator(".studio-g")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator(".studio-g")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/?studio=1");
  await expect(page.locator(".studio-g")).toHaveAttribute("data-theme", "dark");
  await page.goto("/?studio=1&theme=light");
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await expect(page.locator(".studio-g")).toHaveAttribute("data-theme", "light");
});

test("failed removal preserves the draft and reveals the first invalid label", async ({ page, email }) => {
  const buyer = crypto.randomUUID(), token = crypto.randomUUID(), id = crypto.randomUUID();
  await users.insertOne({ _id: buyer, role: "buyer", email,
    session: createHash("sha256").update(token).digest("hex"), expires: new Date(Date.now() + 300000) });
  await scenes.insertOne({ _id: id, buyer, created: new Date(), slots: [
    { category: "lamp", attributes: "orange", box: [0, 0, 0.3, 0.4], uncertain: false },
    { category: "keyboard", attributes: "white", box: [0.4, 0.5, 0.9, 0.8], uncertain: false },
  ] });
  await page.goto("/");
  await page.context().addCookies([{ url: page.url(), name: "zen", value: token }]);
  await page.goto("/?lang=en&scene=" + id);
  const editor = page.locator(".studio-g-review");
  const description = editor.getByRole("textbox");
  await expect(description).toHaveValue("orange");
  await description.fill("");
  await expect(description).toHaveValue("");
  await editor.getByRole("button", { name: /^2.*Keyboard/ }).click();
  await editor.getByRole("combobox").selectOption("lamp");
  await description.fill("draft");
  const remove = editor.getByRole("button", { name: "Remove item 2" });
  await remove.click();
  await expect(editor.getByRole("alert")).toContainText("Check label 1 · Lamp");
  await expect(description).toBeFocused();
  await description.fill("orange");
  await editor.getByRole("button", { name: /^2.*Keyboard/ }).click();
  await expect(description).toHaveValue("draft");
  await expect(editor.getByRole("combobox")).toHaveValue("lamp");
  await scenes.deleteOne({ _id: id, buyer });
  await remove.click();
  await expect(editor.getByRole("alert")).toContainText("Couldn’t remove");
  await expect(description).toHaveValue("draft");
  await expect(editor.getByRole("combobox")).toHaveValue("lamp");
});

for (const leave of [true, false]) {
  test(leave ? "sample survives a late label save" : "normal label save focuses the matched item", async ({ page, email }) => {
    const buyer = crypto.randomUUID(), token = crypto.randomUUID(), id = crypto.randomUUID();
    await users.insertOne({ _id: buyer, role: "buyer", email,
      session: createHash("sha256").update(token).digest("hex"), expires: new Date(Date.now() + 300000) });
    await scenes.insertOne({ _id: id, buyer, created: new Date(), slots: [
      { category: "lamp", attributes: "orange", box: [0, 0, 0.3, 0.4], uncertain: false },
    ] });
    await page.goto("/");
    await page.context().addCookies([{ url: page.url(), name: "zen", value: token }]);
    await page.goto("/?lang=en&scene=" + id);
    const pending = Promise.withResolvers<import("@playwright/test").Route>();
    await page.route("**/*scene=" + id, pending.resolve, { times: 1 });
    await page.getByRole("button", { name: "Save and match" }).click();
    const route = await pending.promise;
    if (leave) await page.getByRole("button", { name: "Use sample photo" }).click();
    const response = page.waitForResponse(r => !!r.request().headers()["next-action"]);
    await route.continue();
    await (await response).finished();
    await expect(page.locator(".studio-g-review")).toHaveCount(0);
    if (leave) {
      await page.waitForLoadState("networkidle");
      await expect(page.locator(".studio-sample-label")).toBeVisible();
    } else {
      await expect(page.locator("#offer-0")).toBeFocused();
    }
  });
}
