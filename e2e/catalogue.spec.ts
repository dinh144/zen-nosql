import { expect, test } from "@playwright/test";

test("catalogue flag hides the page and API when disabled", async ({ page, request }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA === "1", "Requires the catalogue flag off");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Hỏi về danh mục" })).toHaveCount(0);
  await page.goto("/catalogue");
  await expect(page.getByRole("heading", { name: "Hỏi về danh mục" })).toHaveCount(0);
  expect((await request.post("/api/assistant/qa", { data: {} })).status()).toBe(404);
});

test("buyer asks a catalogue question and follows a grounded citation", async ({ page, request }) => {
  test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Requires live MongoDB Search, Vertex and Claude");
  test.setTimeout(60000);
  expect((await request.post("/api/assistant/qa", { data: {} })).status()).toBe(401);
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.fill("[name=email]", crypto.randomUUID() + "@example.test");
  await page.fill("[name=password]", crypto.randomUUID());
  await page.click("[value=register]");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.getByRole("link", { name: "Hỏi về danh mục" }).click();
  await page.getByLabel("Danh mục").selectOption("mouse");
  await page.getByLabel("Câu hỏi").fill("Cho tôi xem giá và mã SKU của chuột trong kết quả tìm kiếm.");
  const reply = page.waitForResponse("**/api/assistant/qa");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  const response = await reply;
  expect(response.status()).toBe(200);
  expect((await response.json()).hybrid).toBe(true);
  const link = page.getByRole("list", { name: "Nguồn trong danh mục" }).getByRole("link").first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.locator("article:target")).toContainText(/SKU .+₫/);
  await page.getByLabel("Câu hỏi").fill("Chuột có chịu được tải trọng 300 kg không?");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  await expect(page.getByRole("status")).toContainText("Không đủ thông tin", { timeout: 35000 });
  await expect(page.getByRole("list", { name: "Nguồn trong danh mục" })).toHaveCount(0);
});
