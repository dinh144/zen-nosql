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
  await page.getByRole("button", { name: "Ask zen", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Sign in with a buyer account");
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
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
  await page.getByRole("button", { name: "Hỏi zen" }).click();
  await page.getByLabel("Câu hỏi", { exact: true }).fill("Tìm đèn");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Đèn phù hợp.");
  await expect(dialog).toContainText("search_products");
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  await dialog.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await expect(dialog.getByRole("status")).toContainText("Đã thêm vào giỏ hàng.");
  await dialog.getByRole("link", { name: "G0" }).click();
  await expect(page).toHaveURL(/\/products\/G0/);
  await expect(dialog).toContainText("Đèn phù hợp.");
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Giỏ hàng" }).click();
  await expect(page).toHaveURL(/\/cart/);
  await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Đèn phù hợp.");
  for (const path of ["/", "/catalogue", "/products/G0", "/cart", "/orders"]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Hỏi zen", exact: true })).toBeVisible();
  }
});
