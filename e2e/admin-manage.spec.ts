import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { createHash } from "node:crypto";
import { carts, client, inventory, orders, products, users } from "../lib/db.ts";

const admin = crypto.randomUUID(), buyer = crypto.randomUUID(), token = crypto.randomUUID(), buyerToken = crypto.randomUUID();
const email = "added-" + admin + "@example.test";
const code = "T" + admin.slice(0, 8);
const account = (_id: string, role: "admin" | "buyer", key: string) => ({ _id, email: _id + "@example.test", role,
  session: createHash("sha256").update(key).digest("hex"), expires: new Date(Date.now() + 300000) });

test.beforeAll(async () => {
  await users.insertMany([account(admin, "admin", token), account(buyer, "buyer", buyerToken)]);
  await products.insertOne({ _id: code, seller: "U1", name: "Đèn tiền mặt", category: "lamp", description: "Fixture",
    images: ["/item-0.webp"], attributes: { shade: "dome", finish: "oak" }, variants: [{ sku: code, price: 2000 }] });
  await inventory.insertOne({ _id: code, available: 3, held: 0 });
  await carts.insertOne({ _id: buyer, revision: crypto.randomUUID(), lines: [{ sku: code, price: 2000, qty: 1, name: "Đèn tiền mặt", category: "lamp", seller: "U1", image: "/item-0.webp" }] });
});
test.afterAll(async () => {
  await orders.deleteMany({ buyer }); await carts.deleteOne({ _id: buyer });
  await products.deleteOne({ _id: code }); await inventory.deleteOne({ _id: code });
  await users.deleteMany({ $or: [{ _id: { $in: [admin, buyer] } }, { email }] });
  await client.close();
});

test("a cash order goes from the cart to shipped, and only an admin can manage records", async ({ page, baseURL }) => {
  const as = (value: string) => page.context().addCookies([{ url: baseURL!, name: "zen", value }]);
  await as(buyerToken);
  await page.goto("/admin/users");
  await expect(page).not.toHaveURL(/admin/);
  await page.goto("/cart?lang=vi");
  await page.getByRole("button", { name: /Trả tiền mặt khi nhận hàng|Giữ hàng ngay/ }).filter({ visible: true }).last().click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9-]{36}/);
  const id = new URL(page.url()).pathname.split("/").at(-1)!;

  await as(token);
  await page.goto("/admin?lang=vi");
  await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Đơn hàng" }).click();
  await expect(page.getByRole("heading", { name: "Đơn hàng", level: 1 })).toBeVisible();
  await page.getByRole("textbox", { name: "Mã đơn hoặc mã người mua" }).fill(id);
  await page.getByRole("button", { name: "Tìm", exact: true }).click();
  const row = page.locator(".shop-list [data-slot=accordion-item]");
  await expect(row).toHaveCount(1);
  await row.locator(".shop-trigger").click();
  await row.getByRole("button", { name: "Xác nhận đã thu tiền mặt" }).click();
  await expect(row.locator(".shop-trigger")).toContainText("Đã thanh toán");
  await row.getByRole("button", { name: "Xác nhận đã giao" }).click();
  await expect(row.locator(".shop-trigger")).toContainText("Đã giao");
  expect(await inventory.findOne({ _id: code })).toEqual({ _id: code, available: 2, held: 0 });

  await page.goto("/admin/users?lang=vi");
  await page.getByText("Thêm người dùng", { exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Mật khẩu (từ 10 ký tự)").fill("p".repeat(12));
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByText("Đã lưu.")).toBeVisible();
  await page.goto("/admin/users?lang=vi&q=" + email);
  await row.locator(".shop-trigger").click();
  await row.getByRole("checkbox").check();
  await row.getByRole("button", { name: "Xóa người dùng" }).click();
  await expect(page.getByText("Không tìm thấy kết quả.")).toBeVisible();
  expect(await users.countDocuments({ email })).toBe(0);

  for (const section of ["users", "products", "orders", "shops"]) for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/" + section + "?lang=vi&theme=light");
    await page.locator(".shop-trigger").nth(1).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await new AxeBuilder({ page }).analyze()).violations.map(v => [section, width, v.id, v.nodes[0]?.target])).toEqual([]);
    if (process.env.ZEN_SELLER_SHOTS) await page.screenshot({ path: process.env.ZEN_SELLER_SHOTS + "/admin-" + section + "-" + width + ".png" });
  }
});
