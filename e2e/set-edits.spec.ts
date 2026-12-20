import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("inline edits obey the flag and preview a swap before applying with undo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?studio=1");
  const cheaper = page.getByRole("button", { name: "Tìm món rẻ hơn" });
  if (process.env.ZEN_INLINE_EDITS !== "1") {
    await expect(cheaper).toHaveCount(0);
    return;
  }
  const changed = page.getByRole("list", { name: "Món thay đổi" });
  await expect(changed).toHaveCount(0);
  await page.getByRole("slider").press("End");
  const total = page.locator(".checkout .total strong");
  const before = await total.innerText();
  const pinned = page.locator(".product[data-pinned=true] .name");
  const fixedName = await pinned.innerText();
  await cheaper.first().click();
  await expect(page.locator(".studio-decision-changes")).toContainText(/Nấm.*Trăng.*540\.000/);
  await page.locator(".studio-proposal-details > summary").click();
  await page.locator(".studio-reasons").click();
  await expect(page.locator(".studio-solver")).toContainText("Đổi lần lượt từng món");
  await page.keyboard.press("Escape");
  await expect(changed).toContainText(/Nấm.*790\.000.*Trăng.*250\.000/);
  await expect(page.getByRole("status").filter({ hasText: "Bộ hiện tại chưa đổi." })).toBeVisible();
  await expect(page.getByText("Tổng hiện tại", { exact: true }).locator("..")).toContainText(before);
  await page.getByRole("button", { name: "Áp dụng thay đổi" }).click();
  await expect(total).not.toHaveText(before);
  const swappedCard = page.locator(".product").filter({ hasText: "Đèn bàn Trăng" });
  await expect(swappedCard).toHaveAttribute("data-recently-changed", "true");
  await expect(swappedCard.locator(".offer")).toHaveCSS("opacity", "1");
  await expect(page.locator(".studio-g-applied")).toContainText(/Đã đổi .*Nấm sang .*Trăng · Giảm 540\.000/);
  await expect(pinned).toHaveText(fixedName);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(page.getByRole("dialog", { name: "Đã hoàn tác." })).toBeVisible();
  await expect(page.getByText("Đã hoàn tác.", { exact: true })).toHaveCount(1);
  await expect(total).toHaveText(before);
  await expect(page.getByRole("button", { name: "Hoàn tác" })).toHaveCount(0);
});

test("a round trip on the slider cannot restore a superseded swap", async ({ page }) => {
  test.skip(process.env.ZEN_INLINE_EDITS !== "1", "Inline edits disabled");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?studio=1");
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
  await page.goto("/?studio=1");
  await page.getByRole("slider").press("End");
  await page.getByRole("button", { name: "Xem phương án tiết kiệm" }).press("Enter");
  const apply = page.getByRole("button", { name: "Áp dụng thay đổi" });
  await expect(apply).toBeFocused();
  await page.keyboard.press("Enter");
  const undo = page.getByRole("button", { name: "Hoàn tác" });
  await expect(undo).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Đề xuất của zen" })).toBeFocused();
});

test("inline replacement undo is immediately accessible and restores keyboard focus", async ({ page }) => {
  test.skip(process.env.ZEN_INLINE_EDITS !== "1", "Inline edits disabled");
  await page.goto("/?studio=1");
  const total = page.locator(".checkout .total strong");
  const before = await total.innerText();
  await page.getByRole("button", { name: "Tìm món khác" }).first().click();
  await page.getByRole("button", { name: "Áp dụng thay đổi" }).press("Enter");
  await page.getByRole("button", { name: "Hoàn tác" }).press("Enter");
  const violations = (await new AxeBuilder({ page }).analyze()).violations;
  expect(violations.map(violation => [violation.id, violation.nodes[0]?.target])).toEqual([]);
  await expect(page.getByRole("button", { name: "Đóng thông báo" })).toHaveAttribute("aria-hidden", "false");
  await expect(page.getByRole("heading", { name: "Đề xuất của zen" })).toBeFocused();
  await expect(total).toHaveText(before);
  await expect(page.getByRole("button", { name: "Hoàn tác" })).toHaveCount(0);
});

test("text edits obey the flag and a five-item proposal can be applied, pinned and undone", async ({ page, email }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?studio=1");
  const signIn = page.getByRole("button", { name: "Đăng nhập để nhờ zen chỉnh bộ sản phẩm" });
  if (process.env.ZEN_TEXT_EDITS !== "1") {
    await expect(signIn).toHaveCount(0);
    return;
  }
  test.skip(process.env.ZEN_E2E_FIXTURE_HAIKU !== "1", "Requires the local Haiku fixture");
  await signIn.click();
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(crypto.randomUUID());
  await page.locator("[data-register]").click();
  await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
  await page.locator("[value=register]").click();
  await expect(page.getByRole("button", { name: "Tài khoản", exact: true })).toBeFocused();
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
  await expect(page.locator(".desk-plan-evidence")).toHaveCount(0);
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

test("adding a lamp creates a separate slot when the set already has a lamp", async ({ page, email }) => {
  test.skip(process.env.ZEN_TEXT_EDITS !== "1" || process.env.ZEN_E2E_FIXTURE_HAIKU !== "1", "Requires fixture text edits");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?studio=1");
  await page.getByRole("button", { name: "Đăng nhập để nhờ zen chỉnh bộ sản phẩm" }).click();
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(crypto.randomUUID());
  await page.locator("[data-register]").click();
  await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
  await page.locator("[value=register]").click();
  const lamps = page.locator(".products .product").filter({ has: page.locator(".name").filter({ hasText: "Đèn bàn" }) });
  const slotId = await lamps.first().getAttribute("id");
  await expect(lamps).toHaveCount(1);
  await page.getByRole("textbox", { name: "Nhờ zen chỉnh bộ sản phẩm", exact: true })
    .fill("Thêm một đèn bàn và đặt ngân sách là 5 triệu đồng.");
  await page.getByRole("button", { name: "Xem đề xuất" }).click();
  await expect(page.locator('.studio-decision-changes [data-slot="5"]')).toContainText("Thêm");
  const proposed = await page.locator(".set-edit-ledger dd").nth(1).innerText();
  await page.getByRole("button", { name: "Áp dụng thay đổi" }).click();
  await expect(lamps).toHaveCount(2);
  await expect(lamps.first()).toHaveAttribute("id", slotId!);
  await expect(lamps.last()).toHaveAttribute("id", "offer-4");
  await expect(page.locator(".checkout .total strong")).toHaveText(proposed);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(lamps).toHaveCount(1);
});

for (const lang of ["vi", "en"]) {
  test(`desk plan can be edited with evidence and undone at phone width in ${lang}`, async ({ page, email }) => {
    test.skip(process.env.ZEN_E2E_FIXTURE_HAIKU !== "1", "Requires the local Haiku fixture");
    test.setTimeout(60000);
    const t = (vi: string, en: string) => lang === "en" ? en : vi;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?studio=1&lang=" + lang);
    await page.getByRole("button", { name: t("Đăng nhập để nhờ zen chỉnh bộ sản phẩm", "Sign in to ask zen to adjust your set") }).click();
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(crypto.randomUUID());
    await page.locator("[data-register]").click();
    await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
    await page.locator("[value=register]").click();
    const pinnedRequest = page.locator("#set-edit-text");
    await pinnedRequest.fill(t("Đổi kệ màn hình, rộng 80 cm", "Replace the monitor shelf, width 80 cm"));
    await page.locator(".studio-g-submit-edit").click();
    await expect(page.locator(".studio-g-assistant .zen-status")).toContainText("80 cm");
    await expect(page.locator(".studio-g-assistant .zen-status")).toContainText(t("Bỏ ghim", "Unpin"));
    const rail = page.locator(".products");
    await rail.getByRole("button", { name: t("Bỏ ghim Kệ màn hình", "Unpin Monitor shelf"), exact: true }).click();
    await rail.getByRole("button", { name: t("Ghim Bàn phím", "Pin Keyboard"), exact: true }).click();
    const pin = rail.locator(".product[data-pinned=true] .name");
    const pinned = await pin.innerText();
    const total = page.locator(".checkout .total strong");
    const initial = await total.innerText();
    const text = page.getByRole("textbox", { name: t("Nhờ zen chỉnh bộ sản phẩm", "Ask zen to adjust your set") });
    const submit = page.getByRole("button", { name: t("Xem đề xuất", "Preview edit") });
    const apply = page.getByRole("button", { name: t("Áp dụng thay đổi", "Apply change") });
    await text.fill("fixture timeout");
    await submit.click();
    await expect(page.getByRole("status").filter({ hasText: t("chưa xử lý được", "couldn’t process") })).toBeVisible();
    await expect(page.getByRole("button", { name: t("Thử lại", "Try again"), exact: true })).toBeVisible();
    await expect(total).toHaveText(initial);
    if (lang === "vi") {
      let intercept!: (route: import("@playwright/test").Route) => void;
      const intercepted = new Promise<import("@playwright/test").Route>(resolve => { intercept = resolve; });
      await page.route("**/?studio=1&lang=vi", intercept, { times: 1 });
      await text.fill("fixture style");
      await text.dispatchEvent("compositionstart");
      await text.press("Enter");
      await text.dispatchEvent("compositionend");
      await expect(submit).toBeEnabled();
      await text.fill("fixture style");
      await text.press("Enter");
      const route = await intercepted;
      try {
        await expect(text).toBeFocused();
        await expect(text).toHaveJSProperty("readOnly", true);
        await expect(page.locator(".studio-g-submit-edit")).toBeDisabled();
        await expect(page.getByRole("status").filter({ hasText: "sửa yêu cầu khi tìm xong" })).toBeVisible();
        await text.press("x");
        await expect(text).toHaveValue("fixture style");
      } finally {
        await route.continue();
      }
    } else {
      await text.fill("fixture style");
      await submit.click();
    }
    const plan = page.getByRole("heading", { name: t("Phối lại góc làm việc", "Desk style plan") });
    await expect(plan).toBeFocused({ timeout: 25000 });
    const evidence = page.locator(".desk-plan-evidence");
    await expect(evidence).toHaveCount(2);
    const row = page.locator(".studio-decision-changes").getByRole("button", { name: /trên ảnh|on photo/ }).first();
    const cues = page.locator(".photo .tag[data-proposal-cue=true]");
    await expect(cues).toHaveCount(2);
    const proposedName = (await row.innerText()).split(" → ").at(-1)?.split(/[+−]/)[0].trim();
    expect(proposedName).toBeTruthy();
    await expect(cues.first()).toHaveAccessibleName(new RegExp(proposedName!));
    await expect(cues.first()).toContainText(t("Đề xuất", "Proposed"));
    await expect(text).toHaveCount(0);
    await row.press("Enter");
    await expect(cues.first()).toHaveAttribute("aria-pressed", "true");
    await expect(row).toHaveAttribute("aria-pressed", "true");
    const close = page.getByRole("button", { name: t("Đóng xem trước", "Close item preview") });
    await expect(close).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(row).toBeFocused();
    await cues.first().click();
    await expect(row).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".studio-photo-preview small")).toHaveText(t("Đề xuất trên ảnh tham chiếu", "Proposal on the reference photo"));
    await expect(page.locator(".studio-photo-preview strong")).toContainText(lang === "en" ? /\d,\d{3}\s₫$/ : /\d\.\d{3}\s₫$/);
    await close.click();
    await expect(cues.first()).toBeFocused();
    await expect(page.getByText(t("Tổng hiện tại", "Current total"), { exact: true }).locator("..")).toContainText(initial);
    const currentRemaining = page.locator(".studio-budget-feedback strong");
    const proposedRemaining = page.getByText(t("Còn lại nếu áp dụng", "Remaining if applied"), { exact: true }).locator("..");
    await expect(currentRemaining).toContainText(t("Còn lại (hiện tại)", "Remaining now"));
    await expect(proposedRemaining.locator("dd")).not.toHaveText(
      (await currentRemaining.innerText()).replace(t("Còn lại (hiện tại) ", "Remaining now "), ""),
    );
    await expect(page.locator("[data-zen-buy-set]")).toHaveCount(0);
    await expect(page.locator(".desk-plan")).not.toHaveAttribute("open", "");
    const lamp = rail.locator(".product").first().locator(".name");
    const originalLamp = await lamp.innerText();
    await page.locator(".desk-plan > summary").click();
    await page.getByLabel("1 · " + t("Đèn bàn", "Lamp")).selectOption("");
    await expect(apply).toBeDisabled();
    await page.getByRole("button", { name: t("Cập nhật theo lựa chọn", "Update preview") }).click();
    await expect(plan).toBeFocused({ timeout: 25000 });
    const changedRows = page.locator(".studio-decision-changes li");
    await expect(changedRows.first()).toBeVisible();
    const slots = (rows: typeof evidence) => rows.evaluateAll(elements => elements.map(e => e.getAttribute("data-slot")));
    const changed = await slots(changedRows);
    expect(changed).not.toContain("1");
    expect(await slots(evidence)).toEqual(changed);
    await expect(page.getByLabel("1 · " + t("Đèn bàn", "Lamp"))).toHaveValue("");
    await page.locator(".studio-proposal-details > summary").click();
    await page.locator(".studio-reasons").click();
    const solver = page.locator(".studio-solver");
    await expect(solver).toContainText(t("Đã kiểm tra mọi cách phối", "Checked every combination"));
    await expect(solver.locator("li").first()).toBeVisible();
    await expect(solver).toContainText(t("Không đúng màu yêu cầu", "Different from the requested finish"));
    if (process.env.ZEN_DISCOVERY_SHOTS)
      await solver.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/decision-" + lang + ".png" });
    await page.keyboard.press("Escape");
    await evidence.first().locator("summary").press("Enter");
    await expect(evidence.first()).toContainText(t("Hạng từ khóa / vector văn bản", "Keyword / text-vector rank"));
    await apply.click();
    const undo = page.getByRole("button", { name: t("Hoàn tác", "Undo") });
    await expect(undo).toBeFocused();
    await expect(pin).toHaveText(pinned);
    await expect(lamp).toHaveText(originalLamp);
    await undo.press("Enter");
    await expect(total).toHaveText(initial);
    await expect(evidence).toHaveCount(0);
    await expect(cues).toHaveCount(0);
    await expect(text).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
}

test("Studio proposal is accessible at phone and desktop widths in both themes", async ({ page, email }) => {
  test.skip(process.env.ZEN_E2E_FIXTURE_HAIKU !== "1", "Requires the local Haiku fixture");
  test.setTimeout(60000);
  await page.goto("/?studio=1");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(crypto.randomUUID());
  await page.locator("[data-register]").click();
  await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
  await page.locator("[value=register]").click();
  await expect(page.getByRole("button", { name: "Tài khoản", exact: true })).toBeVisible();
  for (const [width, theme] of [[360, "light"], [360, "dark"], [390, "light"], [390, "dark"], [1440, "light"], [1440, "dark"]] as const) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 900 });
    await page.goto("/?studio=1&theme=" + theme);
    if (process.env.ZEN_DISCOVERY_SHOTS) {
      await expect(page.getByRole("button", { name: "Tài khoản", exact: true })).toBeVisible();
      await page.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/studio-" + width + "-" + theme + ".png" });
    }
    const field = page.getByRole("textbox", { name: "Nhờ zen chỉnh bộ sản phẩm" });
    await field.fill("fixture style");
    await page.getByRole("button", { name: "Xem đề xuất" }).click();
    await expect(page.getByRole("heading", { name: "Phối lại góc làm việc" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Áp dụng thay đổi" })).toBeInViewport();
    if (width <= 390) {
      const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
      const photo = (await page.locator(".studio-g-sample-photo .desk").boundingBox())!;
      const proposal = (await page.locator(".studio-g-assistant").boundingBox())!;
      expect(title.y + title.height).toBeLessThanOrEqual(photo.y);
      expect(photo.width).toBe(width);
      expect(proposal.width).toBeGreaterThan(width * 0.8);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const violations = (await new AxeBuilder({ page }).analyze()).violations;
    expect(violations.map((violation) => [violation.id, violation.nodes[0]?.target])).toEqual([]);
    if (process.env.ZEN_DISCOVERY_SHOTS) {
      await page.locator(".studio-decision-changes button").first().click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
      path: process.env.ZEN_DISCOVERY_SHOTS + "/studio-proposal-" + width + "-" + theme + ".png",
      fullPage: width <= 390,
      });
    }
  }
});

for (const lang of ["vi", "en"]) {
  test(`a single click reveals repeatable proposal reasons on both screens in ${lang}`, async ({ page, email }) => {
    test.skip(process.env.ZEN_TEXT_EDITS !== "1");
    test.setTimeout(90000);
    const en = lang === "en";
    await page.goto("/?studio=1&theme=light&lang=" + lang);
    await page.getByRole("button", { name: en ? "Sign in" : "Đăng nhập", exact: true }).click();
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(crypto.randomUUID());
    await page.locator("[data-register]").click();
    await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
    await page.locator("[value=register]").click();
    const prompt = async (request: string) => {
      await page.locator("#set-edit-text").fill(request);
      await page.locator(".studio-g-submit-edit").click();
    };
    const status = page.locator(".studio-g-assistant .zen-status");
    await prompt(en ? "Black headphones and keyboard, budget 3,5 million VND" :
      "Đổi tai nghe và bàn phím sang màu đen. Ngân sách 3.500.000 đồng.");
    await expect(status).toContainText(en ? "No matching finish for Headphones" : "Tai nghe không có màu yêu cầu");
    await prompt(en ? "Ivory keyboard, budget 3 million" :
      "Phối lại góc làm việc theo phong cách tối giản, tông màu sáng, ưu tiên trắng ngà. Ngân sách tối đa 3 triệu đồng.");
    await expect(page.locator(".studio-g-assistant")).toContainText(en ? /exceeds your budget by|Proposed total/ : /vượt ngân sách|Tổng đề xuất/, { timeout: 25000 });
    console.log(lang, "ivory result", (await page.locator(".studio-g-assistant").innerText()).slice(-260));
    let first: string | undefined;
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.reload();
      await prompt(en ? "Give the set a minimalist black theme" :
        "Phối lại góc làm việc theo tông tối giản màu đen, giữ nguyên món đã ghim.");
      const trigger = page.getByRole("button", { name: en ? /Other options/ : /Các phương án khác/ });
      await expect(trigger).toBeInViewport({ timeout: 25000 });
      await trigger.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.locator("li").first()).toBeInViewport();
      await dialog.evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
      expect((await new AxeBuilder({ page }).analyze()).violations.map(v => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual([]);
      await expect(dialog).toContainText(en ? "Checked every combination" : "Đã kiểm tra mọi cách phối");
      const result = await dialog.innerText();
      console.log(lang, width, result.split("\n").slice(0, 5).join(" "));
      if (first) expect(result).toBe(first);
      first = result;
      expect(await dialog.evaluate(d => Array.from(d.querySelectorAll("*")).filter(e =>
        /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight).length)).toBe(0);
      if (process.env.ZEN_DISCOVERY_SHOTS)
        await page.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/reasons-" + lang + "-" + width + ".png" });
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    }
  });
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`rail pin plays only on explicit pinning with motion preference ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion, colorScheme: "dark" });
    await page.goto("/?studio=1&lang=en");
    const pin = page.locator(".products .pin").first();
    await expect(pin).toHaveAttribute("aria-pressed", "false");
    await pin.evaluate(button => {
      const observer = new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node instanceof SVGSVGElement && node.querySelector("g")) {
              button.setAttribute("data-plays", String(Number(button.getAttribute("data-plays")) + 1));
            }
          }
        }
      });
      observer.observe(button, { childList: true });
    });
    await pin.hover();
    await expect(pin.locator("svg g")).toHaveCount(0);
    await pin.press("Enter");
    await expect(pin).toBeFocused();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    if (reducedMotion === "no-preference") {
      await expect(pin.locator("svg g")).toHaveCSS("transform", /^matrix/);
    }
    await expect(pin.locator("svg g")).toHaveCount(0);
    await expect(pin.locator("svg")).toHaveAttribute("fill", "currentColor");
    await page.getByRole("slider").press("End");
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await pin.press("Space");
    await expect(pin).toHaveAttribute("aria-pressed", "false");
    expect(await pin.getAttribute("data-plays")).toBe(reducedMotion === "reduce" ? null : "1");
  });
}

test("trusted Vietnamese IME input submits only on plain Enter", async ({ page, email, browserName }) => {
  test.skip(browserName !== "chromium", "IME composition requires Chromium CDP");
  test.skip(process.env.ZEN_TEXT_EDITS !== "1" || process.env.ZEN_E2E_FIXTURE_HAIKU !== "1",
    "Requires Studio text edits and the local planner fixture");
  await page.goto("/?studio=1&lang=vi");
  await page.getByRole("button", { name: "Đăng nhập để nhờ zen chỉnh bộ sản phẩm" }).click();
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(crypto.randomUUID());
  await page.locator("[data-register]").click();
  await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
  await page.locator("[value=register]").click();
  const prompt = page.locator("#set-edit-text");
  await expect(page.getByRole("button", { name: "Tài khoản", exact: true })).toBeFocused();
  await prompt.focus();
  await expect(prompt).toBeFocused();
  const cdp = await page.context().newCDPSession(page);
  let requests = 0;
  page.on("request", request => {
    if (request.headers()["next-action"]) requests++;
  });
  // Also count synchronous submissions so a delayed network request cannot mask an early Enter.
  const observed = await prompt.evaluateHandle(input => {
    const events = { keys: [] as [number, boolean, boolean, boolean][], submits: 0 };
    input.addEventListener("keydown", event => {
      const key = event as KeyboardEvent;
      if (key.key === "Enter") events.keys.push([key.keyCode, key.isComposing, key.shiftKey, key.isTrusted]);
    });
    input.closest("form")!.addEventListener("submit", () => events.submits++);
    return events;
  });
  const confirm = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 229 };
  const text = "Thêm cây xanh";
  for (let i = 1; i <= text.length; i++) {
    await cdp.send("Input.imeSetComposition", { text: text.slice(0, i), selectionStart: i, selectionEnd: i });
  }
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...confirm });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...confirm });
  await cdp.send("Input.insertText", { text });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...confirm });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...confirm });
  await page.keyboard.press("Shift+Enter");
  await expect(prompt).toHaveValue(text + "\n");
  expect(await observed.jsonValue()).toEqual({
    keys: [[229, true, false, true], [229, false, false, true], [13, false, true, true]], submits: 0,
  });
  expect(requests).toBe(0);

  const response = page.waitForResponse(r => !!r.request().headers()["next-action"]);
  await page.keyboard.press("Enter");
  await (await response).finished();
  expect(await observed.evaluate(events => events.keys.at(-1))).toEqual([13, false, false, true]);
  expect(await observed.evaluate(events => events.submits)).toBe(1);
  expect(requests).toBe(1);
  await cdp.detach();
});

for (const check of ["cancellation", "contrast"]) {
  test("pending request " + check, async ({ page, email }) => {
    test.skip(process.env.ZEN_TEXT_EDITS !== "1" || process.env.ZEN_E2E_FIXTURE_HAIKU !== "1");
    await page.goto("/?studio=1&lang=en");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(crypto.randomUUID());
    await page.locator("[data-register]").click();
    await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
    await page.locator("[value=register]").click();
    const text = page.locator("#set-edit-text");
    await text.fill("fixture style");
    const pending = Promise.withResolvers<import("@playwright/test").Route>();
    await page.route("**/?studio=1&lang=en", pending.resolve, { times: 1 });
    await text.press("Enter");
    const route = await pending.promise;
    try {
      if (check === "contrast") {
        const button = page.locator(".studio-g-submit-edit");
        await expect(button.locator(":scope > .studio-searching")).toHaveCSS("color", await button.evaluate(el => getComputedStyle(el).color));
      } else {
        await page.locator(".products .pin").first().click();
        await expect(page.locator(".studio-g-assistant [role=status]")).toContainText("Search cancelled");
      }
    } finally {
      await route.continue();
    }
    if (check === "contrast") return;
    await expect(text).toBeEditable();
    await expect(text).toHaveValue("fixture style");
  });
}
