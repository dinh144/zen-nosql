import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { createHash } from "node:crypto";
import { MongoClient } from "mongodb";
import type { User } from "../lib/model.ts";

const client = new MongoClient(process.env.MONGODB_URI!);
const users = client.db("goc").collection<User>("users");

test.afterAll(() => client.close());

test("admin alone can run the MongoDB check and review seven local days", async ({ page }) => {
  const id = crypto.randomUUID();
  const token = crypto.randomUUID();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/$/);
  try {
    await users.insertOne({ _id: id, email: id + "@example.test", role: "buyer",
      session: createHash("sha256").update(token).digest("hex"), expires: new Date(Date.now() + 300000) });
    await page.context().addCookies([{ name: "zen", value: token, url: page.url() }]);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/$/);
    await users.updateOne({ _id: id }, { $set: { role: "admin" } });
    await page.goto("/admin?lang=en");
    await expect(page.getByRole("heading", { name: "Marketplace overview" })).toBeVisible();
    await expect(page.locator(".market-days > div")).toHaveCount(7);
    await page.getByRole("link", { name: "VI", exact: true }).click();
    for (const theme of ["dark", "light"]) {
      await page.goto("/admin?theme=" + theme);
      await page.getByRole("button", { name: "Chạy kiểm tra" }).press("Enter");
      const evidence = page.locator(".market-readout");
      await expect(evidence).toContainText("lines.seller_1_created_-1", { timeout: 15000 });
      await expect(evidence).toContainText("Đã hoàn tác");
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await expect(page.locator(".market nav svg").first()).toBeVisible();
        await expect(page.locator(".market nav svg").last()).toBeVisible();
        await page.evaluate(() => { window.scrollTo(0, 0); return document.fonts.ready; });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        const violations = (await new AxeBuilder({ page }).analyze()).violations;
        expect(violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
        if (process.env.ZEN_DISCOVERY_SHOTS) {
          await page.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/admin-" + width + "-" + theme + ".png", fullPage: true });
        }
      }
    }
    await users.updateOne({ _id: id }, { $set: { role: "seller" } });
    await page.getByRole("button", { name: "Chạy kiểm tra" }).click();
    await expect(page.locator(".market-readout")).toHaveCount(0);
    await page.reload();
    await expect(page).toHaveURL(/\/seller\/inventory/);
  } finally {
    await users.deleteOne({ _id: id });
  }
});
