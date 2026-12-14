import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { test } from "./fixtures";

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
  const reply = await page.request.post("/api/assistant/qa", { headers: { "Accept-Language": "en" }, data: {} });
  expect(reply.status()).toBe(401);
  expect(await reply.json()).toEqual({ error: "Sign in with a buyer account to ask about products." });
});

test("catalogue flag hides the page and API when disabled", async ({ page, request }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA === "1", "Requires the catalogue flag off");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Danh mục" })).toHaveCount(0);
  await page.goto("/catalogue");
  await expect(page.getByRole("heading", { name: "Hỏi về sản phẩm" })).toHaveCount(0);
  await page.goto("/products/G0");
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.locator(".offer-grid")).toHaveCount(0);
  expect((await request.post("/api/assistant/qa", { data: {} })).status()).toBe(404);
});

for (const lang of ["vi", "en"]) test("buyer asks a catalogue question and follows a grounded citation in " + lang, async ({ page, email, request }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1" || process.env.ZEN_E2E_FIXTURE_HAIKU === "1", "Requires live MongoDB Search, Vertex and Claude");
  test.setTimeout(60000);
  expect((await request.post("/api/assistant/qa", { data: {} })).status()).toBe(401);
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", crypto.randomUUID());
  await page.click("[value=register]");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.getByRole("link", { name: "Danh mục" }).click();
  const en = lang === "en";
  if (en) await page.getByRole("link", { name: "EN", exact: true }).click();
  await page.getByRole("navigation", { name: en ? "Product categories" : "Loại sản phẩm" })
    .getByRole("link", { name: en ? "Mouse" : "Chuột", exact: true }).click();
  await expect(page).toHaveURL(/category=mouse/);
  const form = page.getByRole("region", { name: en ? "Ask about products" : "Hỏi về sản phẩm" }).locator("form");
  await expect(form.locator(".catalogue-question-category")).toContainText(en ? "Mouse" : "Chuột");
  const visible = await page.locator(".browse-card .browse-price small").allTextContents();
  const question = form.getByLabel(en ? "Question" : "Câu hỏi", { exact: true });
  const ask = form.getByRole("button", { name: en ? "Ask question" : "Gửi câu hỏi" });
  await question.fill(en ? "Show prices and SKUs of mice in these results."
    : "Cho tôi xem giá và mã SKU của chuột trong các kết quả này.");
  const reply = page.waitForResponse("**/api/assistant/qa");
  await ask.click();
  const response = await reply;
  expect(response.status()).toBe(200);
  const data = await response.json();
  expect(data.grid).toBe(true);
  await expect(page.getByText(en ? "This answer covers only the products shown on this page."
    : "Câu trả lời chỉ dựa trên các sản phẩm đang hiển thị.")).toBeAttached();
  const prices = page.getByRole("list", { name: en ? "Prices and SKUs" : "Giá và mã sản phẩm" });
  const variants = data.citations.flatMap((item: { variants: { sku: string; price: number }[] }) => item.variants)
    .sort((a: { price: number }, b: { price: number }) => a.price - b.price);
  expect(variants.length).toBeGreaterThan(0);
  for (const variant of variants) expect(visible).toContain(variant.sku);
  await expect(prices.getByRole("link")).toHaveCount(variants.length);
  const link = prices.getByRole("link").first();
  await expect(link).toContainText(variants[0].sku);
  await expect(link).toContainText(new Intl.NumberFormat(en ? "en-GB" : "vi-VN").format(variants[0].price));
  await expect(link).toBeVisible();
  if (process.env.ZEN_DISCOVERY_SHOTS) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      const theme = await page.locator("main").getAttribute("data-theme");
      await page.locator(".dir-g-catalogue-grid").screenshot({
        path: process.env.ZEN_DISCOVERY_SHOTS + "/qa-" + lang + "-" + width + "-" + theme + ".png",
      });
    }
  }
  const sources = page.locator(".dir-g-answer [data-slot=collapsible-trigger]");
  await sources.press("Enter");
  await expect(sources).toHaveAttribute("aria-expanded", "true");
  const specs = page.locator(".dir-g-records [data-slot=collapsible-trigger]").first();
  await specs.press("Space");
  await expect(specs).toHaveAttribute("aria-expanded", "true");
  await expect(sources).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".dir-g-records article").last()).toHaveCSS("opacity", "1");
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual([]);
  await link.click();
  await expect(page.locator("article:target")).toContainText(/SKU .+₫/);
  await expect(page.locator("article:target .citation-link").first()).toHaveAttribute("href", /\/products\//);
  await expect(page.locator(".dir-g-evidence img").first()).toHaveAttribute("loading", "lazy");
  await question.fill(en ? "Can these mice support 300 kg?" : "Chuột có chịu được tải trọng 300 kg không?");
  await ask.click();
  await expect(page.locator(".dir-g-answer").getByRole("status")).toContainText(en ? "isn’t enough information" : "Không đủ thông tin", { timeout: 35000 });
  await expect(prices).toHaveCount(0);
});
