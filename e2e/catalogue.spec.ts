import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { carts, users } from "../lib/db";

test("guest requests to retired prototypes return 404", async ({ request }) => {
  for (const path of [
    "/dir-a", "/dir-b", "/dir-b/catalogue", "/dir-c", "/dir-g", "/dir-g/catalogue", "/dir-e",
    "/proto/a", "/proto/b", "/proto/c",
  ]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
test("English and the selected theme travel between Studio and catalogue", async ({ page }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  for (const lang of ["vi", "en"]) {
    const html = await (await page.request.get("/catalogue?lang=" + lang)).text();
    expect(html).toContain('<html lang="' + lang + '"');
    expect(html).toContain('property="og:locale" content="' + (lang === "en" ? "en_GB" : "vi_VN") + '"');
  }
  await page.goto("/?studio=1");
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Browse products" })).toBeVisible();
  await expect(page.getByRole("main")).toHaveAttribute("lang", "en");
  await expect(page.getByText("Browse freely. Sign in as a buyer to ask a question.")).toBeVisible();
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "en_GB");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /desk/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("link", { name: "Dark theme" }).click();
  await expect(page.getByRole("main")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("main")).toHaveAttribute("lang", "en");
  await page.getByRole("link", { name: "Back to Studio" }).click();
  await expect(page.getByRole("heading", { name: "Desk builder" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
  await page.getByRole("button", { name: "Ask zen", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Sign in with a buyer account");
  await page.getByRole("dialog").evaluate(async element => {
    await Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished));
  });
  const violations = (await new AxeBuilder({ page }).analyze()).violations;
  const details = await Promise.all(violations.flatMap(violation => violation.nodes.map(async node => ({
    id: violation.id, target: node.target, html: node.html, summary: node.failureSummary,
    colors: await page.locator(node.target.join(" ")).first().evaluate(element => {
      const style = getComputedStyle(element);
      return { color: style.color, background: style.backgroundColor };
    }),
  }))));
  expect(details).toEqual([]);
});

test("catalogue flag hides the page and assistant when disabled", async ({ page }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA === "1", "Requires the catalogue flag off");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Danh mục" })).toHaveCount(0);
  await page.goto("/catalogue");
  await expect(page.getByRole("heading", { name: "Hỏi về sản phẩm" })).toHaveCount(0);
  await page.goto("/products/G0");
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.locator(".offer-grid")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hỏi zen" })).toHaveCount(0);
});

test("assistant sign-in on direct Studio load updates Studio account and cart", async ({ page, email }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?studio=1&theme=dark");
  await page.getByRole("button", { name: "EN", exact: true }).click();
  const slider = page.getByRole("slider");
  await slider.press("End");
  const budget = await slider.getAttribute("aria-valuenow");
  const pin = page.locator(".products .pin").first();
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  const products = await page.locator(".products .product").allTextContents();
  const pinned = await page.locator(".products .product[data-pinned=true]").count();
  await page.evaluate(() => { (window as Window & { studioMarker?: boolean }).studioMarker = true; });
  await page.getByRole("button", { name: "Ask zen", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign in" }).click();
  const login = page.locator("dialog[open]");
  await expect(page.locator('[data-slot="sheet-content"]')).toHaveCSS("opacity", "1");
  await expect(login.locator("form")).toHaveCSS("display", "grid");
  for (const name of ["Close", "Create account"]) {
    expect((await login.getByRole("button", { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => ({ id: v.id, nodes: v.nodes.map(node => ({ target: node.target, html: node.html, summary: node.failureSummary })) }))).toEqual([]);
  await login.locator("[name=email]").fill(email);
  await login.locator("[name=password]").fill(crypto.randomUUID());
  await login.locator("[data-register]").click();
  await login.locator("[name=confirmation]").fill(await login.locator("[name=password]").inputValue());
  await login.locator("[value=register]").click();
  await expect(login).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & { studioMarker?: boolean }).studioMarker)).toBe(true);
  await expect(slider).toHaveAttribute("aria-valuenow", budget!);
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  expect(await page.locator(".products .product").allTextContents()).toEqual(products);
  await expect(page.locator(".products .product[data-pinned=true]")).toHaveCount(pinned);
  await expect(page.getByRole("button", { name: "Account", exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Account", exact: true }).first().click();
  await expect(page.getByText(email)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("[data-zen-buy-set]").click();
  await expect(page.getByRole("dialog", { name: "Cart" })).toBeVisible();
  await expect(page.locator("dialog[open]").locator("[name=password]")).toHaveCount(0);
});

test("assistant clears partial results on failed streams and accepts retries", async ({ page, email }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  const citation = { _id: "fixture", name: "Partial product", category: "lamp", attributes: {}, seller: "zen", variants: [{ sku: "G0", price: 100000, available: 1 }] };
  let count = 0;
  const requests: { messages: { content: string }[] }[] = [];
  await page.route("**/api/assistant/chat", async route => {
    requests.push(JSON.parse(route.request().postData()!));
    count++;
    const partial = `event: step\ndata: ${JSON.stringify({ id: "1", tool: "partial-tool", pipeline: "hybrid", state: "done" })}\n\nevent: products\ndata: ${JSON.stringify({ items: [citation] })}\n\n`;
    const body = count === 1 || count === 3 ? partial + (count === 1 ? 'event: error\ndata: {"message":"failed"}\n\n' : "") : 'event: delta\ndata: {"text":"Success"}\n\nevent: done\ndata: {}\n\n';
    await route.fulfill({ contentType: "text/event-stream", body });
  });
  await page.goto("/catalogue");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).first().click();
  const login = page.locator("dialog[open]");
  await login.locator("[name=email]").fill(email);
  await login.locator("[name=password]").fill(crypto.randomUUID());
  await login.locator("[data-register]").click();
  await login.locator("[name=confirmation]").fill(await login.locator("[name=password]").inputValue());
  await login.locator("[value=register]").click();
  await expect(login).toHaveCount(0);
  await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
  const panel = page.getByRole("dialog");
  for (let index = 1; index <= 4; index++) {
    if (index === 2) {
      await panel.getByRole("button", { name: "Thử lại" }).click();
    } else {
      await panel.getByLabel("Câu hỏi", { exact: true }).fill(`Question ${index}`);
      await panel.getByRole("button", { name: "Gửi câu hỏi" }).click();
    }
    if (index % 2) {
      await expect(panel.getByRole("status")).toContainText("Không thể trả lời");
      await expect(panel.getByRole("textbox")).toHaveValue(`Question ${index}`);
      await expect(panel.getByText("Partial product")).toHaveCount(0);
      await expect(panel.getByText("partial-tool")).toHaveCount(0);
      await expect(panel.getByRole("button", { name: "Thêm vào giỏ" })).toHaveCount(0);
    } else {
      await expect(panel.getByText("Success", { exact: true })).toHaveCount(index / 2);
      if (index === 2) expect(requests[1].messages).toEqual(requests[0].messages);
      else expect(requests[index - 1].messages.some(message => message.content === `Question ${index - 1}`)).toBe(false);
    }
  }
});

test("buyer streams assistant results and adds a product", async ({ page, email }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  const citation = { _id: "fixture", name: "Đèn mẫu", category: "lamp", attributes: {}, seller: "zen", variants: [{ sku: "G0", price: 100000, available: 1 }] };
  const text = "**Đèn phù hợp.**\n\n| | Giá |\n| --- | --- |\n| G0 | 100.000 ₫ |\n\n- [Chi tiết](https://example.invalid)\n- ![Ảnh](https://example.invalid) <button>Không mở</button>";
  await page.route("**/api/assistant/chat", route => route.fulfill({ contentType: "text/event-stream", body:
    `event: step\ndata: ${JSON.stringify({ id: "1", tool: "search_products", pipeline: "hybrid", state: "done" })}\n\nevent: delta\ndata: ${JSON.stringify({ text })}\n\nevent: products\ndata: ${JSON.stringify({ items: [citation] })}\n\nevent: done\ndata: {}\n\n` }));
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", crypto.randomUUID());
  await page.locator("[data-register]").click();
  await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
  await page.click("[value=register]");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.goto("/cart");
  await expect(page.getByText("Giỏ hàng đang trống")).toBeVisible();
  const trigger = page.getByRole("button", { name: "Hỏi zen" });
  await trigger.press("Enter");
  await expect(page.getByLabel("Câu hỏi", { exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Chuột nào rẻ nhất và còn hàng?" }).press("Enter");
  await expect(page.getByLabel("Câu hỏi", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Câu hỏi", { exact: true })).toHaveValue("Chuột nào rẻ nhất và còn hàng?");
  await page.getByLabel("Câu hỏi", { exact: true }).fill("Tìm đèn");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("strong").filter({ hasText: "Đèn phù hợp." })).toBeVisible();
  await expect(dialog.getByRole("cell", { name: "100.000 ₫" })).toBeVisible();
  await expect(dialog.getByRole("columnheader", { name: "Tiêu chí" })).toBeVisible();
  await expect(dialog.getByRole("heading", { level: 1, name: "Hỏi zen" })).toBeVisible();
  await expect(page.locator("#zen-page")).toHaveJSProperty("inert", true);
  await dialog.evaluate(async panel => {
    await Promise.all(panel.getAnimations().map(animation => animation.finished));
  });
  await page.locator("#zen-page button").first().evaluate(button => button.focus());
  await expect(dialog.locator(":focus")).toHaveCount(1);
  for (const key of ["Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect(dialog.locator(":focus")).toHaveCount(1);
  }
  await expect(dialog.getByRole("listitem")).toHaveCount(2);
  await expect(dialog.locator('[src*="example.invalid"], [href*="example.invalid"]')).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Không mở" })).toHaveCount(0);
  await expect(dialog).toContainText("Tìm sản phẩm");
  await expect(dialog.getByText("Còn 1", { exact: true })).toHaveCount(process.env.ZEN_CHAT_SURFACE === "native" ? 0 : 1);
  await expect(dialog).not.toContainText(/search_products|hybrid|\*\*|\|/);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/_next/image**", async route => { await blocked; await route.continue(); });
  await dialog.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await expect(dialog.getByRole("status")).toContainText("Đã thêm vào giỏ hàng.");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(page.locator("#zen-page")).toHaveJSProperty("inert", false);
  const thumbnail = page.locator(".purchase-cart-grid .purchase-line img").first();
  try {
    await expect(thumbnail).toBeVisible();
    await expect(thumbnail).toHaveJSProperty("naturalWidth", 0);
    await expect(thumbnail).toHaveCSS("background-image", /data:image\/svg/);
  } finally { release(); }
  await expect.poll(() => thumbnail.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText("Giỏ hàng đang trống")).toHaveCount(0);
  await expect(page.getByRole("spinbutton")).toHaveValue("1");
  await expect(page.getByRole("button", { name: "Giữ hàng ngay" }).first()).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  const checkout = page.locator(".purchase-reserve button[type=submit]");
  await expect(checkout).toBeVisible();
  expect(await checkout.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  })).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
  await dialog.getByRole("link", { name: "G0" }).click();
  await expect(page).toHaveURL(/\/products\/G0/);
  await expect(dialog).toContainText("Đèn phù hợp.");
  await dialog.getByRole("button", { name: "Đóng" }).click();
  await page.getByRole("link", { name: "Giỏ hàng" }).click();
  await expect(page).toHaveURL(/\/cart/);
  await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Đèn phù hợp.");
  for (const path of ["/", "/catalogue", "/products/G0", "/cart", "/orders"]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Hỏi zen", exact: true })).toBeVisible();
  }
});

test("assistant keeps overlapping product batches with their answers", async ({ page, email }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  const variant = (sku: string) => ({ sku, price: 100000, available: 1 });
  const product = (id: string, skus: string[]) => ({ _id: id, name: id, category: "lamp", attributes: {}, seller: "zen", variants: skus.map(variant) });
  const requests: { messages: Record<string, unknown>[] }[] = [];
  const event = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
  await page.route("**/api/assistant/chat", async route => {
    requests.push(JSON.parse(route.request().postData()!));
    const batches = requests.length === 1
      ? [[product("First product", ["G0", "G1"])], [product("First product", ["G1", "G2"]), product("Second product", ["G3"])], [product("First product", ["G2"]), product("Second product", ["G3"])]]
      : [[product("Next product", ["G4"])]];
    await route.fulfill({ contentType: "text/event-stream", body: event("delta", { text: `Answer ${requests.length}` }) + batches.map(items => event("products", { items })).join("") + event("done", {}) });
  });
  await page.goto("/catalogue");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).first().click();
  const login = page.locator("dialog[open]");
  await login.locator("[name=email]").fill(email);
  await login.locator("[name=password]").fill(crypto.randomUUID());
  await login.locator("[data-register]").click();
  await login.locator("[name=confirmation]").fill(await login.locator("[name=password]").inputValue());
  await login.locator("[value=register]").click();
  await expect(login).toHaveCount(0);
  await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
  const panel = page.getByRole("dialog");
  for (const question of ["First question", "Next question"]) {
    await panel.getByLabel("Câu hỏi", { exact: true }).fill(question);
    await panel.getByRole("button", { name: "Gửi câu hỏi" }).click();
    await expect(panel.getByText(question === "First question" ? "Answer 1" : "Answer 2", { exact: false })).toBeVisible();
  }
  const first = panel.locator('[data-role="assistant"]').filter({ hasText: "Answer 1" });
  const second = panel.locator('[data-role="assistant"]').filter({ hasText: "Answer 2" });
  await expect(first.locator("article")).toHaveCount(2);
  for (const sku of ["G0", "G1", "G2", "G3"]) await expect(first.getByRole("link", { name: sku, exact: true })).toHaveCount(1);
  await expect(second.locator("article")).toHaveCount(1);
  await expect(second.getByRole("link", { name: "G4", exact: true })).toHaveCount(1);
  expect(requests[1].messages).toEqual([{ role: "user", content: "First question" }, { role: "assistant", content: "Answer 1" }, { role: "user", content: "Next question" }]);
});

for (const lang of ["vi", "en"]) for (const theme of ["light", "dark"]) {
  test(`assistant composer contrast ${lang} ${theme}`, async ({ page, email }, testInfo) => {
    test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
    await page.goto(`/catalogue?lang=${lang}&theme=${theme}`);
    await page.getByRole("button", { name: lang === "vi" ? "Đăng nhập" : "Sign in", exact: true }).first().click();
    const login = page.locator("dialog[open]");
    await login.locator("[name=email]").fill(email);
    await login.locator("[name=password]").fill(crypto.randomUUID());
    await login.locator("[data-register]").click();
    await login.locator("[name=confirmation]").fill(await login.locator("[name=password]").inputValue());
    await login.locator("[value=register]").click();
    await expect(login).toHaveCount(0);
    await page.getByRole("button", { name: lang === "vi" ? "Hỏi zen" : "Ask zen", exact: true }).click();
    const panel = page.getByRole("dialog");
    const luminance = (color: string) => {
      const channels = color.match(/[\d.]+/g)!.slice(0, 3).map(value => Number(value) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    for (const state of ["empty", "typed"] as const) {
      const textbox = panel.getByRole("textbox");
      if (state === "typed") await textbox.fill("Draft question");
      const send = panel.getByRole("button", { name: lang === "vi" ? "Gửi câu hỏi" : "Send question" });
      if (state === "empty") await expect(send).toBeDisabled();
      else await expect(send).toBeEnabled();
      const colors = await textbox.evaluate(element => ({
        color: getComputedStyle(element).color,
        placeholder: getComputedStyle(element, "::placeholder").color,
        background: getComputedStyle(element).backgroundColor,
        groupOpacity: getComputedStyle(element.closest('[data-slot="input-group"]')!).opacity,
      }));
      expect(colors.groupOpacity).toBe("1");
      expect(colors.background).not.toMatch(/rgba\([^)]*,\s*(?:0|0\.\d+)\)$/);
      const background = luminance(colors.background);
      const ratios = [colors.color, colors.placeholder].map(color => {
        const foreground = luminance(color);
        return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
      });
      await testInfo.attach(`composer-colors-${state}`, { body: JSON.stringify({ ...colors, ratios }), contentType: "application/json" });
      for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
      const violations = (await new AxeBuilder({ page }).analyze()).violations;
      await testInfo.attach(`axe-${state}`, { body: JSON.stringify(violations, null, 2), contentType: "application/json" });
      expect(violations).toEqual([]);
    }
  });
}

test("assistant bounds history and clears it between buyer sessions", async ({ page, email }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  const requests: { messages: { role: string; content: string }[]; lang: string; page: { category?: string } }[] = [];
  const secondEmail = crypto.randomUUID() + "@example.test";
  await page.route("**/api/assistant/chat", async route => {
    const body = route.request().postData()!;
    expect(Buffer.byteLength(body)).toBeLessThanOrEqual(4096);
    requests.push(JSON.parse(body));
    await route.fulfill({ contentType: "text/event-stream", body: `event: delta\ndata: ${JSON.stringify({ text: "Đ".repeat(1500) })}\n\nevent: done\ndata: {}\n\n` });
  });
  await page.goto("/catalogue");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).first().click();
  const login = page.locator("dialog[open]");
  await login.locator("[name=email]").fill(email);
  await login.locator("[name=password]").fill(crypto.randomUUID());
  await login.locator("[data-register]").click();
  await login.locator("[name=confirmation]").fill(await login.locator("[name=password]").inputValue());
  await login.locator("[value=register]").click();
  await expect(login).toHaveCount(0);
  await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
  const panel = page.getByRole("dialog");
  await page.setViewportSize({ width: 390, height: 844 });
  for (let index = 0; index < 3; index++) {
    await panel.getByLabel("Câu hỏi", { exact: true }).fill("đ".repeat(400));
    await panel.getByRole("button", { name: "Gửi câu hỏi" }).click();
    await expect.poll(() => requests.length).toBe(index + 1);
    await expect(panel.getByText("Đ".repeat(1500), { exact: false })).toHaveCount(index + 1);
  }
  const history = panel.getByRole("region", { name: "Lịch sử hội thoại" });
  await expect.poll(() => history.evaluate(element => element.scrollHeight - element.clientHeight - element.scrollTop)).toBeLessThanOrEqual(1);
  await history.focus();
  await expect(history).toBeFocused();
  await history.press("Home");
  await expect.poll(() => history.evaluate(element => element.scrollTop)).toBe(0);
  expect(await history.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(violation => violation.id)).toEqual([]);
  expect(requests[0].page.category).toBe("lamp");
  expect(requests[2].messages).toHaveLength(1);
  await panel.getByRole("button", { name: "Đóng" }).click();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  try {
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    const secondLogin = page.locator("dialog[open]");
    await secondLogin.locator("[name=email]").fill(secondEmail);
    await secondLogin.locator("[name=password]").fill(crypto.randomUUID());
    await secondLogin.locator("[data-register]").click();
    await secondLogin.locator("[name=confirmation]").fill(await secondLogin.locator("[name=password]").inputValue());
    await secondLogin.locator("[value=register]").click();
    await expect(secondLogin).toHaveCount(0);
    await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
    await expect(page.getByRole("dialog")).not.toContainText("đ".repeat(20));
  } finally {
    const second = await users.findOne({ email: secondEmail });
    if (second) { await carts.deleteOne({ _id: second._id }); await users.deleteOne({ _id: second._id }); }
  }
});
