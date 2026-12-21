import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { createHash } from "node:crypto";
import { MongoClient } from "mongodb";
import { db as appDb } from "../lib/db.ts";
import { passwordHash } from "../lib/password.ts";
import type { User } from "../lib/model.ts";

const client = new MongoClient(process.env.MONGODB_URI!);
const users = client.db(appDb.databaseName).collection<User>("users");

test.afterAll(() => client.close());

async function expectComparison(page: Page, en: boolean) {
  const benchmark = page.getByRole("region", { name: en ? "Vector quantization benchmark" : "Đo kiểm lượng tử hóa véc-tơ" });
  await expect(benchmark.locator("time")).toHaveAttribute("datetime", "2026-12-20");
  await expect(benchmark).toContainText(en ? "not live deployment metrics" : "không phải số liệu của hệ thống đang chạy");
  await expect(benchmark.getByRole("cell")).toHaveText(en
    ? ["0.91", "1.00", "29.55", "25.10", "19,599,360", "15,634,432"]
    : ["0,91", "1,00", "29,55", "25,10", "19.599.360", "15.634.432"]);
  const rankings = page.locator(".market-rankings");
  const results = page.locator(".market-search + div");
  await expect(results).toContainText(en ? "may match the category alone" : "có thể chỉ khớp loại sản phẩm");
  if (process.env.ZEN_AUTOEMBED !== "1") {
    await expect(results).toContainText(en ? "Voyage unavailable" : "Voyage không khả dụng");
    await expect(rankings.getByText(en ? "This run: Voyage did not run." : "Lần chạy này: Không chạy tìm kiếm bằng Voyage.")).toHaveCount(2);
    await expect(page.locator(".market-proof")).toContainText(en ? "Semantic index · not configured" : "Chỉ mục ngữ nghĩa · chưa cấu hình");
    await expect(rankings).not.toContainText(en ? "Raw semantic score" : "Điểm gốc ngữ nghĩa");
  }
  await expect(rankings.getByRole("heading")).toHaveText([en ? "Keyword only" : "Chỉ từ khóa", "$rankFusion", "$scoreFusion"]);
  if (process.env.ZEN_E2E_FIXTURE_HAIKU === "1" && !process.env.BASELINE_VECTOR) {
    await expect(rankings.locator("li")).toHaveCount(3);
    await expect(rankings.getByText(en ? "Could not create the vector or combine the search results."
      : "Chưa tạo được véc-tơ hoặc chưa chạy được tìm kiếm kết hợp.", { exact: true })).toHaveCount(2);
  } else {
    await expect(rankings.locator("li")).toHaveCount(9, { timeout: 30000 });
    await expect(rankings).toContainText(en ? /Raw scores:.*Vector \d+/ : /Điểm gốc:.*Véc-tơ \d+/);
    if (process.env.ZEN_AUTOEMBED !== "1") {
      await expect(rankings.getByText(en ? "Weights · Keyword 1 · Vertex 1" : "Trọng số · Từ khóa 1 · Vertex 1", { exact: true })).toHaveCount(2);
    }
  }
}

test("admin alone can run the MongoDB check and review seven local days", async ({ page }) => {
  test.setTimeout(120000);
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
    await expect(page.locator(".market-sales-data tbody tr")).toHaveCount(7);
    await expect(page.locator(".market-sales-chart .recharts-label-list text")).toHaveCount(7);
    await expect(page.getByText("Latest week with sales")).toBeVisible();
    const date = page.locator("#week-end");
    const latest = await date.inputValue();
    const calendar = page.locator(".market-date input[name=end]");
    await page.getByRole("link", { name: "Today", exact: true }).click();
    await expect(date).toHaveValue(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
    for (const end of ["2000-02-31", "9999-01-01"]) {
      await page.goto("/admin?lang=en&theme=light&exclude=1&end=" + end);
      await expect(page).toHaveURL(/theme=light&exclude=1&notice=date$/);
      await expect(page.locator("main").getByRole("alert")).toContainText("Invalid or future date");
      await expect(date).toHaveValue(latest);
      await expect(page.getByRole("checkbox", { name: "Exclude Stripe test orders from sales" })).toBeChecked();
    }
    await expect(page.getByText(/Stripe test orders excluded/)).toBeVisible();
    await expect(page.getByText(/External refunds/)).toBeVisible();
    await expect(page.getByText(/Deleting an account manually/)).toBeVisible();
    await date.fill("28/02/2000");
    const picker = page.getByRole("button", { name: "Choose date" });
    await picker.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Choose date" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: /28/ })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByRole("button", { name: /29/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(picker).toBeFocused();
    await expect(date).toHaveValue("29/02/2000");
    await date.fill("31/02/2000");
    expect(await date.evaluate(input => (input as HTMLInputElement).checkValidity())).toBe(false);
    await page.getByLabel("Week ending").fill("01/03/2000");
    await page.getByRole("button", { name: "View week" }).click();
    await expect(page).toHaveURL(/end=2000-03-01/);
    await expect(calendar).toHaveValue("2000-03-01");
    await page.getByText("View daily figures", { exact: true }).click();
    await expect(page.getByRole("table", { name: "Paid orders by day" })).toBeVisible();
    await expect(page.locator(".market-sales-data time").first()).toHaveText("24/02");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press("Tab");
    const daily = page.getByRole("region", { name: "Daily figures" });
    await expect(daily).toBeFocused();
    await expect(daily).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => daily.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByRole("link", { name: "Refresh" })).toHaveAttribute("href", /end=2000-03-01/);
    await expect(page.getByText(/This checks the search indexes/)).toBeVisible();
    await page.getByRole("button", { name: "Run last-unit race" }).click();
    const race = page.locator(".market-race");
    await expect(race).toContainText("Successful 1 · Conflicts 1");
    await expect(race).toContainText("Available 1 → 0 · Reserved 0 → 1");
    const sku = (await race.innerText()).match(/race-\d{13}-[a-f0-9-]{36}/)?.[0];
    expect(sku).toBeTruthy();
    expect(await client.db(users.dbName).collection<{ _id: string }>("inventory").findOne({ _id: sku })).toBeNull();
    await page.route("**/admin?**", async route => {
      if (route.request().method() === "POST") await new Promise(resolve => setTimeout(resolve, 1000));
      await route.continue();
    });
    await page.getByRole("button", { name: "Run check" }).click();
    const rotating = page.getByRole("button", { name: "Checking…" }).locator("svg");
    await expect(rotating).toHaveAttribute("aria-hidden", "true");
    await expect(rotating).toHaveCSS("transform", /^matrix/);
    await expect(page.locator(".market-readout")).toContainText("Source SKU · G4");
    await expect(page.locator(".market-readout")).toContainText("Winning SKU");
    if (process.env.ZEN_AUTOEMBED !== "1") {
      await expect(page.locator(".market-readout")).toContainText("Semantic index · not configured");
      await expect(page.locator(".market-readout")).toContainText("Voyage unavailable");
    }
    await expect(page.getByRole("heading", { name: "Recent shop orders · explain" })).toBeVisible();
    const cursor = page.locator(".market-cursor-plan");
    await expect(cursor).toContainText("lines.seller_1_created_-1__id_-1");
    await expect(cursor).toContainText(/11 results · \d+ index keys examined · \d+ documents examined/);
    await expect(cursor).toContainText("Blocking sort · No");
    await page.getByRole("button", { name: "Orange lamp" }).press("Enter");
    const category = page.getByRole("combobox", { name: "Product category" });
    await expect(category).toContainText("Lamp");
    await category.press("Enter");
    await page.getByRole("option", { name: "Mouse" }).click();
    await expect(category).toContainText("Mouse");
    await page.getByRole("button", { name: "Orange lamp" }).press("Enter");
    await expect(page.getByLabel("Search label")).toHaveValue("orange dome");
    await page.getByLabel("Search label").fill("white dome");
    await page.getByRole("button", { name: "Compare live" }).click();
    await expect(page.getByText("“white dome Lamp”", { exact: false })).toBeVisible();
    await expectComparison(page, true);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const theme of ["light", "dark"]) {
        await page.goto("/admin?lang=en&end=2000-03-01&exclude=1&theme=" + theme);
        await expect(page.locator("main")).toHaveAttribute("data-theme", theme);
        await expect(page.getByLabel("Search label")).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.fonts.ready);
        const { violations } = await new AxeBuilder({ page }).include(".market-proof").analyze();
        expect(violations.map(v => [v.id, v.nodes[0]?.target])).toEqual([]);
      }
    }
    await page.getByRole("link", { name: "AI usage" }).click();
    await page.getByRole("link", { name: "VI", exact: true }).click({ timeout: 8000 });
    await expect(page).toHaveURL(/#market-ai$/);
    await expect(page.getByRole("link", { name: "Chi phí AI" })).toHaveAttribute("aria-current", "location");
    await expect(page.getByRole("checkbox", { name: "Loại đơn thanh toán thử qua Stripe khỏi doanh thu" })).toBeChecked();
    await expect(page.getByText(/Hoàn tiền ngoài hệ thống/)).toBeVisible();
    await expect(page.getByText(/Khi xóa tài khoản thủ công/)).toBeVisible();
    await expect(calendar).toHaveValue("2000-03-01");
    await expect(page.getByLabel("Ngày kết thúc tuần báo cáo")).toHaveValue("01/03/2000");
    await page.getByRole("link", { name: "Tuần gần nhất có doanh thu" }).click();
    await expect(date).toHaveValue(latest);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const theme of ["dark", "light"]) {
      await page.goto("/admin?theme=" + theme);
      await expect(page.locator(".market-balance")).toBeInViewport();
      await page.getByRole("button", { name: "Chạy kiểm tra" }).press("Enter");
      const still = page.getByRole("button", { name: "Đang kiểm tra…" }).locator("svg");
      await expect(still).toHaveClass(/lucide-refresh-cw/);
      await expect(still).toHaveCSS("transform", "none");
      const evidence = page.locator(".market-readout");
      await expect(evidence).toContainText("lines.seller_1_created_-1", { timeout: 15000 });
      await expect(evidence).toContainText("Mã nguồn · G4");
      await expect(evidence).toContainText("Mã đứng đầu");
      await expect(page.locator(".market-cursor-plan")).toContainText("Bước sắp xếp riêng · Không");
      await expect(evidence).toContainText("Đã hoàn tác");
      await expect(page.getByRole("button", { name: "Chạy lại" })).toBeFocused();
      await expect(evidence).toContainText("Trước → trong giao dịch → sau hoàn tác");
      await expect(page.getByText(/Quan sát lúc/)).toBeVisible();
      await page.getByRole("button", { name: "Thử giữ đồng thời" }).click();
      await expect(race).toContainText("Thành công 1 · Xung đột 1");
      await expect(race).toContainText("Đã xóa mã thử");
      await expect(page.getByLabel("Nhãn tìm kiếm")).toHaveValue("than chì, cầm kiểu vuốt");
      await page.getByRole("button", { name: "So sánh trực tiếp" }).click();
      await expectComparison(page, false);
      await expect(page.locator(".market-search + div")).toContainText("than chì, cầm kiểu vuốt · Chuột");
      await page.locator(".market-sales-data summary").press("Enter");
      await expect(page.getByRole("region", { name: "Số liệu theo ngày" })).toBeVisible();
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await page.evaluate(() => { window.scrollTo(0, 0); return document.fonts.ready; });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        const violations = (await new AxeBuilder({ page }).analyze()).violations;
        expect(violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
        if (process.env.ZEN_DISCOVERY_SHOTS) {
          const suffix = width + "-" + theme + ".png";
          await page.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/admin-report-" + suffix, fullPage: true, timeout: 10000 });
          await page.locator(".market-week").screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/admin-week-picker-" + suffix, timeout: 10000 });
          await page.locator(".market-proof").screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/admin-evidence-" + suffix, timeout: 10000 });
        }
      }
    }
    await users.updateOne({ _id: id }, { $set: { role: "seller" } });
    await page.getByRole("button", { name: "Chạy lại" }).click();
    await expect(page.locator(".market-readout")).toHaveCount(0);
    await page.reload();
    await expect(page).toHaveURL(/\/seller\/inventory/);
  } finally {
    await client.db(users.dbName).collection("aiUsage").deleteMany({ buyer: id });
    await users.deleteOne({ _id: id });
  }
});

for (const role of ["seller", "admin"] as const) {
  test(role + " signs in from Studio and lands on the role home with preferences", async ({ page }) => {
    const id = crypto.randomUUID();
    const email = id + "@example.test";
    const password = crypto.randomUUID();
    try {
      await users.insertOne({ _id: id, email, role, hash: await passwordHash(password) });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/?studio=1");
      await page.getByRole("button", { name: "EN", exact: true }).click();
      await page.getByRole("button", { name: "Dark theme" }).click();
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.fill("[name=email]", email);
      await page.fill("[name=password]", password);
      await page.click("[value=login]");
      await expect(page).toHaveURL((role === "seller" ? "/seller/inventory" : "/admin") + "?lang=en&theme=dark");
      await expect(page.getByRole("heading", { name: role === "seller" ? "Inventory" : "Marketplace overview" })).toBeVisible();
      await expect(page.locator("main")).toHaveAttribute("data-theme", "dark");
      for (const theme of ["light", "dark"]) {
        const route = (role === "seller" ? "/seller/inventory" : "/admin") + "?lang=en&theme=" + theme;
        const toggle = page.getByRole("button", { name: "Toggle navigation" });
        async function checkSidebar(view: string) {
          await expect(page.getByRole("group", { name: "Preferences", exact: true })).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => window.innerWidth));
          const menu = page.getByRole("navigation", { name: "Main navigation" });
          const items = menu.getByRole("listitem");
          await expect(items).toHaveCount(role === "seller" ? 2 : 7);
          for (const item of await items.all()) {
            await expect(item).toHaveCSS("list-style-type", "none");
            const icon = item.getByRole("link").locator("svg");
            await expect(icon).toBeVisible();
            if (view !== "1440-collapsed") continue;
            const rail = await menu.locator("xpath=ancestor::*[@data-slot='sidebar-container']").boundingBox();
            const box = await icon.boundingBox();
            expect(rail).toBeTruthy();
            expect(box).toBeTruthy();
            expect(box!.width).toBeGreaterThan(0);
            expect(box!.height).toBeGreaterThan(0);
            expect(box!.x).toBeGreaterThanOrEqual(rail!.x);
            expect(box!.x + box!.width).toBeLessThanOrEqual(rail!.x + rail!.width);
          }
          const { violations } = await new AxeBuilder({ page }).analyze();
          expect(violations.map(v => [v.id, v.nodes[0]?.target])).toEqual([]);
          if (process.env.ZEN_DISCOVERY_SHOTS)
            await page.screenshot({ path: process.env.ZEN_DISCOVERY_SHOTS + "/" + role + "-sidebar-" + view + "-" + theme + ".png" });
        }
        await page.context().clearCookies({ name: "sidebar_state" });
        await page.setViewportSize({ width: 1440, height: 900 });
        if (theme === "dark") {
          await page.emulateMedia({ forcedColors: "active", colorScheme: "light", reducedMotion: "reduce" });
          await page.goto(route);
          await expect(page.getByRole("group", { name: "Preferences", exact: true })).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          const { violations } = await new AxeBuilder({ page }).analyze();
          expect(violations.map(v => [v.id, v.nodes[0]?.target])).toEqual([]);
          await page.emulateMedia({ forcedColors: "none", colorScheme: "light", reducedMotion: "no-preference" });
        }
        await page.goto(route);
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        if (role === "seller") {
          await page.getByRole("textbox", { name: "SKU" }).press("Control+b");
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
        }
        await toggle.evaluate(node => node.dispatchEvent(new KeyboardEvent("keydown", {
          key: "b", ctrlKey: true, repeat: true, bubbles: true,
        })));
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        await checkSidebar("1440-open");
        await toggle.press("Enter");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await page.reload();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await checkSidebar("1440-collapsed");
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(route);
        await toggle.press("Enter");
        const sheet = page.getByRole("dialog");
        await expect(sheet).toBeVisible();
        await expect(sheet).toHaveCSS("opacity", "1");
        await expect(sheet.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
        await checkSidebar("390-sheet");
        await page.keyboard.press("Escape");
        await expect(sheet).toHaveCount(0);
        await expect(toggle).toBeFocused();
      }
    } finally {
      await users.deleteOne({ _id: id });
    }
  });
}

test("mobile admin can submit a typed week without scripts", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const id = crypto.randomUUID();
  const token = crypto.randomUUID();
  try {
    await users.insertOne({ _id: id, role: "admin", email: id + "@example.test",
      session: createHash("sha256").update(token).digest("hex"), expires: new Date(Date.now() + 60000) });
    await page.goto("/");
    await context.addCookies([{ url: page.url(), name: "zen", value: token }]);
    await page.goto("/admin?lang=en&theme=dark");
    await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Sign out" })).toBeVisible();
    await page.getByLabel("Week ending").fill("29/02/2000");
    await page.getByRole("button", { name: "View week" }).click();
    await expect(page).toHaveURL(/end=2000-02-29/);
    await expect(page.getByLabel("Week ending")).toHaveValue("29/02/2000");
  } finally {
    await context.close();
    await users.deleteOne({ _id: id });
  }
});
