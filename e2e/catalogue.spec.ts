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
  await page.goto("/");
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Browse products" })).toBeVisible();
  await expect(page.getByRole("main")).toHaveAttribute("lang", "en");
  await expect(page.getByText("Browse freely. Sign in as a buyer to ask a question.")).toBeVisible();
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

test("buyer asks a catalogue question and follows a grounded citation", async ({ page, email, request }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Requires live MongoDB Search, Vertex and Claude");
  test.setTimeout(60000);
  expect((await request.post("/api/assistant/qa", { data: {} })).status()).toBe(401);
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", crypto.randomUUID());
  await page.click("[value=register]");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.getByRole("link", { name: "Danh mục" }).click();
  const question = page.getByRole("region", { name: "Hỏi về sản phẩm" }).locator("form");
  await question.getByRole("combobox", { name: "Danh mục" }).selectOption("mouse");
  await page.getByLabel("Câu hỏi").fill("Cho tôi xem giá và mã SKU của chuột trong kết quả tìm kiếm.");
  const reply = page.waitForResponse("**/api/assistant/qa");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  const response = await reply;
  expect(response.status()).toBe(200);
  expect((await response.json()).hybrid).toBe(true);
  const prices = page.getByRole("list", { name: "Giá và mã sản phẩm" });
  const data = await response.json();
  const variants = data.citations.flatMap((item: { variants: { sku: string; price: number }[] }) => item.variants)
    .sort((a: { price: number }, b: { price: number }) => a.price - b.price);
  await expect(prices.getByRole("link")).toHaveCount(variants.length);
  const link = prices.getByRole("link").first();
  await expect(link).toContainText(variants[0].sku);
  await expect(link).toContainText(new Intl.NumberFormat("vi-VN").format(variants[0].price));
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.locator("article:target")).toContainText(/SKU .+₫/);
  await expect(page.locator("article:target .citation-link").first()).toHaveAttribute("href", /\/products\//);
  await expect(page.locator(".dir-g-evidence img").first()).toHaveAttribute("loading", "lazy");
  await page.getByLabel("Câu hỏi").fill("Chuột có chịu được tải trọng 300 kg không?");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  await expect(page.getByRole("status")).toContainText("Không đủ thông tin", { timeout: 35000 });
  await expect(prices).toHaveCount(0);
});
