import { chromium, expect } from "@playwright/test";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fixtureBrowserProxy } from "../../e2e/fixture-network.mjs";

const live = process.env.VIDEO_TARGET === "live";
const directory = process.env.VIDEO_WORK_DIR;
const origin = live ? "https://52.74.10.31.sslip.io" : "http://127.0.0.1:4428";
const reports = join(directory, "report");
const cleanup = join(directory, "cleanup.json");
const selected = new Set(process.argv.slice(2));
const parts = ["title", "studio", "chat", "image", "checkout", "seller", "admin"];
if (!selected.size || [...selected].some(part => !parts.includes(part))) throw Error("Choose explicit capture parts");
if (!live && (process.env.VIDEO_TARGET !== "rehearsal" || process.env.ZEN_TEST_DB !== "goc_e2e" || process.env.ZEN_E2E_FIXTURE_HAIKU !== "1")) throw Error("Expected isolated rehearsal");
if (live && (process.env.ZEN_E2E_FIXTURE_HAIKU || process.env.BASELINE_VECTOR || process.env.NODE_OPTIONS)) throw Error("Mixed capture modes");
await mkdir(reports, { recursive: true, mode: 0o700 });
const records = JSON.parse(await readFile(cleanup, "utf8").catch(error => {
  if (error.code !== "ENOENT") throw error;
  return '{"orders":[],"scenes":[]}';
}));
const desktop = { width: 1920, height: 1080 };
const options = { baseURL: origin, locale: "vi-VN", viewport: desktop, serviceWorkers: "block", colorScheme: "light", reducedMotion: "reduce",
  ...live ? {} : { proxy: fixtureBrowserProxy } };
const browser = await chromium.launch();
const temporary = [];
let stage = "setup";

async function saveId(kind, id) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw Error();
  if (!records[kind].includes(id)) records[kind].push(id);
  await writeFile(cleanup, JSON.stringify(records, null, 2), { mode: 0o600 });
}

async function signIn(role) {
  stage = `${role} sign-in`;
  let email, password;
  if (live) {
    const file = "/home/dinh/.config/zen-demo-logins.json";
    if ((await stat(file)).mode & 0o077) throw Error();
    const login = JSON.parse(await readFile(file, "utf8"));
    email = login[role];
    password = login[`SEED_${role.toUpperCase()}_PASSWORD`];
    const expected = { buyer: "U21", seller: "U1", admin: "U0" }[role];
    if (email.split("@")[0].toUpperCase() !== expected || !password) throw Error();
  } else {
    const { users, db } = await import("../../lib/db.ts");
    const { passwordHash } = await import("../../lib/password.ts");
    if (db.databaseName !== "goc_e2e") throw Error();
    const id = crypto.randomUUID();
    email = `${id}@example.test`;
    password = crypto.randomUUID();
    await users.insertOne({ _id: id, role, email, hash: await passwordHash(password) });
    temporary.push(id);
  }
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto("/?studio=1&lang=vi&theme=light");
  await page.locator("input[data-zen-photo-ready=true]").waitFor({ state: "attached" });
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  if (new URL(page.url()).origin !== origin) throw Error();
  await dialog.locator("input[type=email]").fill(email);
  await dialog.locator("input[type=password]").fill(password);
  await dialog.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await dialog.waitFor({ state: "hidden", timeout: 15000 });
  return context;
}

async function film(name, session, route, shoot) {
  stage = name;
  const context = await browser.newContext({ ...options, storageState: await session?.storageState(),
    recordVideo: { dir: directory, size: desktop } });
  const page = await context.newPage();
  const video = page.video();
  const start = performance.now();
  const markers = [];
  const timed = async (operation, run) => {
    stage = operation;
    const begin = performance.now() - start;
    await run();
    const end = performance.now() - start;
    markers.push({ type: "wait", start: begin, end, cut: end - begin > 9000 });
  };
  try {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    await shoot(page, timed);
    await page.waitForTimeout(2000);
  } finally {
    await context.close();
  }
  await rename(await video.path(), join(directory, name + ".webm"));
  await writeFile(join(directory, name + ".json"), JSON.stringify(markers));
  console.log(name, "captured");
}

async function shot(page, name, locator) {
  stage = `report ${name}`;
  await page.waitForTimeout(700);
  await (locator ?? page).screenshot({ path: join(reports, name + ".png"), animations: "disabled" });
}

async function studio(page, timed) {
  const input = page.locator("input[data-zen-photo-ready=true]");
  await input.waitFor({ state: "attached" });
  await timed("desk recognition", async () => {
    await input.setInputFiles("/tmp/claude-1000/s/078500815444/scratchpad/desk-photos/desk-10922370.jpg");
    await page.locator(".studio-g-review textarea").first().waitFor({ timeout: 90000 });
  });
  const source = await page.locator('img[src^="/photos/"]').first().getAttribute("src");
  await saveId("scenes", source.split("/").pop());
  await shot(page, "photo");
  await page.waitForTimeout(4200);
  await timed("match desk", async () => {
    await page.getByRole("button", { name: "Lưu và phối" }).click();
    await page.getByRole("slider").waitFor({ timeout: 75000 });
  });
  await page.waitForTimeout(4300);
  stage = "inline replacement";
  await page.getByRole("button", { name: "Tìm món khác" }).first().click();
  const apply = page.getByRole("button", { name: "Áp dụng thay đổi" });
  await apply.waitFor();
  await shot(page, "set");
  await page.waitForTimeout(3500);
  await apply.click();
  await page.waitForTimeout(2400);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await page.waitForTimeout(2000);
  await page.locator("#set-edit-text").fill(live ? "Thêm một đèn bàn nữa, giữ đèn hiện tại, tổng ngân sách dưới 7 triệu đồng." : "thêm một đèn bàn và đặt ngân sách là 5 triệu đồng.");
  await timed("second lamp", async () => {
    await page.getByRole("button", { name: "Xem đề xuất" }).click();
    await apply.waitFor({ timeout: 60000 });
  });
  await page.waitForTimeout(4800);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "proposal-phone");
}

async function chat(page) {
  stage = "empty cart";
  await page.getByRole("heading", { name: "Giỏ hàng đang trống" }).waitFor();
  await page.goto("/catalogue?category=mouse&lang=vi&theme=light");
  if (!live) {
    const { products, inventory } = await import("../../lib/db.ts");
    const item = await products.findOne({ "variants.sku": "G1444" });
    const stock = await inventory.findOne({ _id: "G1444" });
    const variant = item.variants.find(row => row.sku === "G1444");
    const events = [["step", { id: "1", tool: "cheapest_products", state: "done" }], ["delta", { text: "Diễn tập cục bộ" }],
      ["products", { items: [{ _id: item._id, name: item.name, image: item.images[0], seller: "Test", variants: [{ ...variant, available: stock.available }] }] }], ["done", {}]];
    await page.route("**/api/assistant/chat", route => route.fulfill({ contentType: "text/event-stream", body: events.map(([key, data]) => `event: ${key}\ndata: ${JSON.stringify(data)}\n\n`).join("") }));
  }
  stage = "chat and citations";
  await page.getByRole("button", { name: "Hỏi zen", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Câu hỏi", { exact: true }).fill("Chuột nào rẻ nhất và còn hàng không?");
  await page.waitForTimeout(1800);
  const reply = page.waitForResponse(response => response.url() === origin + "/api/assistant/chat" && response.request().method() === "POST");
  await dialog.getByRole("button", { name: "Gửi câu hỏi" }).click();
  const response = await reply;
  if (!response.ok() || !response.headers()["content-type"]?.includes("text/event-stream")) throw Error();
  const link = dialog.getByRole("link", { name: "G1444", exact: true });
  await link.waitFor({ timeout: 65000 });
  const frames = await response.text();
  if (!["step", "products", "delta", "done"].every(key => frames.includes(`event: ${key}`))) throw Error();
  await link.scrollIntoViewIfNeeded();
  await shot(page, "chat", dialog);
  await page.waitForTimeout(3000);
  stage = "add one cited mouse";
  await link.locator("..").getByRole("button", { name: "Thêm vào giỏ" }).click();
  await expect(dialog.getByRole("status")).toContainText("Đã thêm vào giỏ hàng.");
  await page.waitForTimeout(1800);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Giỏ hàng", exact: true }).click();
  await verifyCart(page);
  await shot(page, "cart", page.locator(".purchase-cart-grid"));
  await page.waitForTimeout(3000);
}

async function verifyCart(page) {
  stage = "single cart item and price";
  await expect(page.getByRole("spinbutton")).toHaveValue("1", { timeout: 15000 });
  await expect(page.locator("main")).toContainText("G1444");
  await expect(page.locator(".purchase-cart-summary strong")).toHaveText(/120[.,]000\s*₫/);
  await page.locator("main img").first().evaluate(image => image.decode());
}

async function checkout(session) {
  const page = await session.newPage();
  await page.goto("/cart?lang=vi&theme=light");
  await verifyCart(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "cart-phone");
  await page.setViewportSize(desktop);
  stage = "test checkout";
  await page.getByRole("button", { name: live ? "Thanh toán thử" : "Giữ hàng ngay", exact: true }).filter({ visible: true }).first().click();
  let amountCaptured = false;
  if (live) {
    try {
      await page.waitForURL(url => url.origin === "https://checkout.stripe.com", { timeout: 45000 });
      stage = "Stripe amount only";
      const amount = page.getByText(/^(?:₫|VND)?\s*120[.,\s]?000\s*(?:₫|VND)?$/i).filter({ visible: true }).first();
      await amount.screenshot({ path: join(directory, "amount.png"), timeout: 25000 });
      amountCaptured = true;
    } catch {
      console.error("Checkout amount not captured; checking the order before stopping");
    }
  } else await page.waitForURL(/\/orders\//);
  await page.close();
  const receipt = await session.newPage();
  await receipt.goto("/orders?lang=vi&theme=light");
  const order = receipt.locator('a[href^="/orders/"]').first();
  await order.click();
  await receipt.waitForURL(/\/orders\/[a-f0-9-]{36}/);
  await expect(receipt.locator("main")).toContainText("G1444");
  await expect(receipt.locator("main")).toContainText("Đã giữ hàng");
  await saveId("orders", new URL(receipt.url()).pathname.split("/").pop());
  await shot(receipt, "checkout");
  if (live && !amountCaptured) throw Error();
  if (!live) await receipt.getByRole("button", { name: "Hủy giữ hàng" }).click();
}

async function searchPhoto(page) {
  const section = page.getByRole("region", { name: "Tìm bằng ảnh" });
  await section.locator("input[type=file]").setInputFiles("public/item-0.webp");
  await page.waitForTimeout(2600);
  await section.getByRole("button", { name: "Tìm bằng ảnh" }).click();
  await section.getByRole("status").getByRole("link").first().waitFor({ timeout: 45000 });
  await section.scrollIntoViewIfNeeded();
  await shot(page, "image-search", section);
  await page.waitForTimeout(5500);
}

async function admin(page) {
  await page.locator(".market-sales-chart").waitFor();
  await shot(page, "admin");
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Chuột than chì" }).click();
  await page.getByRole("button", { name: "So sánh trực tiếp" }).click();
  const comparison = page.locator(".market-rankings");
  await expect(comparison).toContainText(/Véc-tơ \d+/, { timeout: 45000 });
  await expect(comparison).toContainText("Điểm gốc");
  await comparison.scrollIntoViewIfNeeded();
  await page.waitForTimeout(9700);
  const benchmark = page.getByRole("region", { name: "Đo kiểm lượng tử hóa véc-tơ" });
  await expect(benchmark).toContainText("50 truy vấn");
  await benchmark.evaluate(node => node.scrollIntoView({ block: "center" }));
  await shot(page, "benchmark", benchmark);
  await page.waitForTimeout(22000);
}

try {
  if (selected.has("title")) await film("01-title", null, "/?studio=1&lang=vi", async page => {
    await page.getByRole("slider").press("End");
    await page.waitForTimeout(3200);
  });
  if (["studio", "chat", "image", "checkout"].some(part => selected.has(part))) {
    const buyer = await signIn("buyer");
    if (selected.has("studio")) {
      if (records.scenes.length) throw Error();
      await film("02-photo", buyer, "/?lang=vi&theme=light", studio);
    }
    if (selected.has("image")) await film("04-image", buyer, "/catalogue?lang=vi&theme=light", searchPhoto);
    if (selected.has("chat")) await film("04-catalogue", buyer, "/cart?lang=vi&theme=light", chat);
    if (selected.has("checkout")) {
      if (records.orders.length) throw Error();
      await checkout(buyer);
    }
    await buyer.close();
  }
  if (selected.has("seller")) await film("07-seller", await signIn("seller"), "/seller/inventory?lang=vi", async page => {
    if (live) await page.locator(".shop-list summary.shop-trigger").nth(1).click();
    await page.waitForTimeout(5000);
    await page.goto("/seller/orders?lang=vi");
    await page.locator("main").waitFor();
    await page.waitForTimeout(4400);
  });
  if (selected.has("admin")) await film("08-admin", await signIn("admin"), "/admin?lang=vi", admin);
  console.log(live ? "Live capture complete" : "Local rehearsal complete");
} catch (error) {
  console.error(`Stopped at ${stage}: ${error.name}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  if (!live) {
    const { client, users, scenes, carts, orders, usage } = await import("../../lib/db.ts");
    for (const buyer of temporary) {
      await users.deleteOne({ _id: buyer });
      await carts.deleteOne({ _id: buyer });
      await orders.deleteMany({ buyer, state: "cancelled" });
      await usage.deleteMany({ buyer });
      for (const id of records.scenes) {
        if ((await scenes.deleteOne({ buyer, _id: id })).deletedCount) await rm(`.photos/${id}`, { force: true });
      }
    }
    await client.close();
  }
}
