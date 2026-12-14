import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { createHash } from "node:crypto";
import { MongoClient } from "mongodb";
import type { Cart, Product, User } from "../lib/model";

const client = new MongoClient(process.env.MONGODB_URI!);
const db = client.db("goc");
const users = db.collection<User>("users");
const carts = db.collection<Cart>("carts");
const buyer = crypto.randomUUID();
const token = crypto.randomUUID();

test.beforeAll(async () => {
  await users.insertOne({
    _id: buyer, role: "buyer", email: buyer + "@example.test",
    session: createHash("sha256").update(token).digest("hex"),
    expires: new Date(Date.now() + 300000),
  });
});
test.afterAll(async () => {
  await carts.deleteOne({ _id: buyer });
  await users.deleteOne({ _id: buyer });
  await client.close();
});

async function login(page: Page) {
  await page.goto("/");
  await page.context().addCookies([{ url: page.url(), name: "zen", value: token }]);
}

async function capture(page: Page, path: string, name: string) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const theme of ["light", "dark"]) {
      await page.goto(path + "?theme=" + theme);
      await expect(page.locator("main.purchases")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const violations = (await new AxeBuilder({ page }).analyze()).violations;
      expect(violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
      if (process.env.ZEN_BUYER_SHOTS) {
        await page.screenshot({ path: process.env.ZEN_BUYER_SHOTS + "/" + name + "-" + width + "-" + theme + ".png", fullPage: true });
      }
    }
  }
}

test("buyer cart is private, priced by shop and stable on refresh", async ({ page }) => {
  await page.goto("/cart");
  await expect(page).toHaveURL(/\/$/);
  await login(page);
  await page.goto("/cart");
  await expect(page.getByText("Giỏ hàng đang trống")).toBeVisible();
  const products = await db.collection<Product>("products").find({ _id: { $in: ["P0", "P1", "P2", "P3"] } }).toArray();
  const lines = products.map((p) => ({ ...p.variants[0], qty: 1, name: p.name, category: p.category, seller: p.seller, image: p.images[0] }));
  const revision = crypto.randomUUID();
  await carts.insertOne({ _id: buyer, revision, lines });
  await capture(page, "/cart", "cart");
  expect((await carts.findOne({ _id: buyer }))?.revision).toBe(revision);
  await expect(page.locator(".purchase-line")).toHaveCount(4);
  const first = page.locator(".purchase-item").first();
  await first.getByRole("spinbutton").fill("2");
  await first.getByRole("button", { name: "Cập nhật" }).click();
  await expect.poll(async () => (await carts.findOne({ _id: buyer }))?.lines[0].qty).toBe(2);
  await first.getByRole("button", { name: "Bỏ món" }).click();
  await expect(page.locator(".purchase-item")).toHaveCount(3);
  await page.getByRole("link", { name: "EN", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Cart", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "VI", exact: true })).toBeFocused();
  await carts.updateOne({ _id: buyer }, { $set: { revision: crypto.randomUUID() } });
  await page.getByRole("button", { name: "Reserve this set" }).press("Enter");
  await expect(page.locator(".purchase-alert")).toBeVisible();
  await page.goto("/paid?id=invalid");
  await expect(page).toHaveURL(/payment=unverified/);
});
