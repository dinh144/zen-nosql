// Run from the repository root against an already running, seeded local app.
// Prototype: node scripts/shoot-report.mjs http://127.0.0.1:3000
// After merge: node --env-file-if-exists=.env scripts/shoot-report.mjs --main http://127.0.0.1:3000
// Main mode needs SEED_BUYER_PASSWORD, SEED_SELLER_PASSWORD and SEED_ADMIN_PASSWORD.
// Enable ZEN_INLINE_EDITS=1 and ZEN_CATALOGUE_QA=1 on the app with AI and search configured.
// Use demo data. Main mode uploads the sample photo and opens the demo buyer's cart.
import { mkdtemp, readdir, rename, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";

const args = process.argv.slice(2);
const main = args[0] === "--main";
if (main) args.shift();
if (args.length > 1) throw new Error("Usage: node scripts/shoot-report.mjs [--main] [LOCAL_ORIGIN]");
const origin = new URL(args[0] ?? "http://127.0.0.1:3000");
if (!["http:", "https:"].includes(origin.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
    origin.username || origin.password || origin.href !== origin.origin + "/") {
  throw new Error("Use a local HTTP origin with no credentials or path.");
}

const studio = main ? "/" : "/dir-g";
const catalogue = main ? "/catalogue" : "/dir-g/catalogue";
const darkStudio = studio + (main ? "?theme=dark" : "");
const lightStudio = studio + (main ? "" : "?theme=light");
const roles = [
  ["BUYER", "u21", ".studio"],
  ["SELLER", "u1", ".shop"],
  ["ADMIN", "u0", ".market"],
];
if (main) {
  for (const [role] of roles) {
    if (!process.env["SEED_" + role + "_PASSWORD"]) throw new Error("Missing demo password for " + role);
  }
}

const images = fileURLToPath(new URL("../docs/report/img/", import.meta.url));
const output = await mkdtemp(join(images, ".shoot-"));
try {
  const browser = await chromium.launch();
  try {
    const newPage = (viewport = { width: 1440, height: 900 }) =>
      browser.newPage({ viewport, locale: "vi-VN", reducedMotion: "reduce" });
    async function open(page, route) {
      const response = await page.goto(new URL(route, origin).href);
      if (!response?.ok()) throw new Error(route + " returned HTTP " + response?.status());
      const styles = page.locator('link[rel="stylesheet"]');
      await expect.poll(() => styles.evaluateAll((links) =>
        links.length > 0 && links.every((link) => link.sheet !== null)),
        { message: "Stylesheets must load for " + route }).toBe(true);
    }
    async function shoot(page, name, fullPage = false) {
      await page.mouse.move(0, 0);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, (image) => image.decode()));
      });
      await page.screenshot({ path: join(output, name + ".jpg"), quality: 88, animations: "disabled", fullPage });
      console.log(name + ".jpg");
    }
    const apply = main ? "Áp dụng thay đổi" : "Áp dụng";
    async function propose(page) {
      if (main) await page.getByRole("button", { name: "Xem phương án tiết kiệm", exact: true }).click();
      await expect(page.getByRole("button", { name: apply, exact: true })).toBeVisible();
    }
    function openLogin(page) {
      return page.getByRole("button", { name: main ? "Đăng nhập" : "Xem giỏ hàng", exact: true }).click();
    }

    const guest = await newPage();
    await open(guest, darkStudio);
    await expect(guest.getByRole("heading", { name: "Đề xuất của zen" })).toBeVisible();
    await shoot(guest, "guest-studio");
    await propose(guest);
    await guest.getByRole("button", { name: apply, exact: true }).click();
    await expect(guest.getByRole("button", { name: "Hoàn tác" })).toBeVisible();
    await shoot(guest, "buyer-set");
    if (main) await guest.locator("[data-zen-buy-set]").click();
    else await openLogin(guest);
    await expect(guest.getByRole("dialog")).toBeVisible();
    await shoot(guest, "guest-sign-in");
    await guest.close();

    const phone = await newPage({ width: 390, height: 844 });
    await open(phone, lightStudio);
    await propose(phone);
    if (main) await phone.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await shoot(phone, "buyer-preview");
    await phone.close();

    if (!main) {
      const sample = await newPage();
      await open(sample, catalogue + "?theme=light");
      await expect(sample.locator(".dir-g-records")).toBeVisible();
      await shoot(sample, "buyer-catalogue");
    } else {
      for (const [role, account, view] of roles) {
        const page = await newPage();
        await open(page, lightStudio);
        await openLogin(page);
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Email").fill(account + "@zen.example");
        await dialog.getByLabel("Mật khẩu").fill(process.env["SEED_" + role + "_PASSWORD"]);
        await dialog.getByRole("button", { name: "Đăng nhập", exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(page.locator(view)).toBeVisible();
        if (role === "BUYER") {
          const photo = fileURLToPath(new URL("../public/desk.webp", import.meta.url));
          await page.locator('input[type="file"]').setInputFiles(photo);
          const review = page.locator(".studio-g-review");
          const photoError = page.getByText("Không đọc được ảnh", { exact: false });
          await expect(review.or(photoError)).toBeVisible({ timeout: 60_000 });
          if (await photoError.isVisible()) throw new Error("The demo app could not analyze the sample photo.");
          await shoot(page, "buyer-photo");
          await page.getByRole("button", { name: "Xem ảnh mẫu" }).click();
          await page.locator("[data-zen-buy-set]").click();
          await expect(dialog.getByRole("button", { name: /^(Giữ hàng ngay|Thanh toán thử)$/ })).toBeVisible();
          await shoot(page, "buyer-checkout");
          await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
          await page.getByRole("button", { name: "Giỏ hàng", exact: true }).click();
          await expect(dialog.getByRole("heading", { name: "Đơn gần đây" })).toBeVisible();
          await dialog.locator("button.line").first().click();
          await expect(page.locator(".order-dialog")).toBeVisible();
          await shoot(page, "buyer-orders");

          await open(page, catalogue);
          await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
          await page.getByLabel("Câu hỏi", { exact: true }).fill("Cho tôi xem giá và mã SKU của chuột.");
          const [response] = await Promise.all([
            page.waitForResponse((res) => new URL(res.url()).pathname === "/api/assistant/chat"),
            page.getByRole("button", { name: "Gửi câu hỏi" }).click(),
          ]);
          if (!response.ok()) throw new Error("Catalogue Q&A returned HTTP " + response.status());
          await expect(page.getByRole("dialog").getByRole("link").first()).toBeVisible({ timeout: 30_000 });
          await shoot(page, "buyer-catalogue", true);
        } else {
          await shoot(page, role.toLowerCase() + "-report", true);
        }
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  for (const name of await readdir(output)) await rename(join(output, name), join(images, name));
} finally {
  await rm(output, { recursive: true, force: true });
}
