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
  await page.goto("/");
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
  await page.goto("/?theme=dark");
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
  await login.locator("[value=register]").click();
  await expect(login).toHaveCount(0);
  await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
  const panel = page.getByRole("dialog");
  for (let index = 1; index <= 4; index++) {
    await panel.getByLabel("Câu hỏi", { exact: true }).fill(`Question ${index}`);
    await panel.getByRole("button", { name: "Gửi câu hỏi" }).click();
    if (index % 2) {
      await expect(panel.getByRole("status")).toContainText("Không thể trả lời");
      await expect(panel.getByText("Partial product")).toHaveCount(0);
      await expect(panel.getByText("partial-tool")).toHaveCount(0);
      await expect(panel.getByRole("button", { name: "Thêm vào giỏ" })).toHaveCount(0);
    } else {
      await expect(panel.locator("p").filter({ hasText: "zen: Success" })).toHaveCount(index / 2);
      expect(requests[index - 1].messages.some(message => message.content === `Question ${index - 1}`)).toBe(false);
    }
  }
});

test("buyer streams assistant results and adds a product", async ({ page, email }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");
  const citation = { _id: "fixture", name: "Đèn mẫu", category: "lamp", attributes: {}, seller: "zen", variants: [{ sku: "G0", price: 100000, available: 1 }] };
  await page.route("**/api/assistant/chat", route => route.fulfill({ contentType: "text/event-stream", body:
    `event: step\ndata: ${JSON.stringify({ id: "1", tool: "search_products", pipeline: "hybrid", state: "done" })}\n\nevent: delta\ndata: ${JSON.stringify({ text: "Đèn phù hợp." })}\n\nevent: products\ndata: ${JSON.stringify({ items: [citation] })}\n\nevent: done\ndata: {}\n\n` }));
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", crypto.randomUUID());
  await page.click("[value=register]");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.goto("/cart");
  await expect(page.getByText("Giỏ hàng đang trống")).toBeVisible();
  await page.getByRole("button", { name: "Hỏi zen" }).click();
  await page.getByLabel("Câu hỏi", { exact: true }).fill("Tìm đèn");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Đèn phù hợp.");
  await expect(dialog).toContainText("search_products");
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  await dialog.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await expect(dialog.getByRole("status")).toContainText("Đã thêm vào giỏ hàng.");
  await dialog.getByRole("button", { name: "Đóng" }).click();
  await expect(dialog).not.toBeVisible();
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
    await secondLogin.locator("[value=register]").click();
    await expect(secondLogin).toHaveCount(0);
    await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
    await expect(page.getByRole("dialog")).not.toContainText("đ".repeat(20));
  } finally {
    const second = await users.findOne({ email: secondEmail });
    if (second) { await carts.deleteOne({ _id: second._id }); await users.deleteOne({ _id: second._id }); }
  }
});
