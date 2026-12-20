// From a production build, under the heavy lock, with a seeded local goc_e2e:
// node scripts/baseline.mjs OUTPUT [REFERENCE]
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { createHash, randomUUID } from "node:crypto";
import childProcess from "node:child_process";
import { fixtureBrowserProxy, fixtureMongoUri } from "../e2e/fixture-network.mjs";
import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { client, db, users, orders, carts, scenes, products, sellers, inventory, usage, noVectors } from "../lib/db.ts";

const instant = "2026-12-14T05:00:00Z";
const base = "http://127.0.0.1:4487";
const [, , out, reference] = process.argv;
const contrast = import.meta.main && process.env.BASELINE_CONTRAST === "1"
  ? await import("./photo-contrast.mjs") : null;
const studioOnly = !!contrast || process.env.BASELINE_STUDIO === "1";
process.env.MONGODB_URI = fixtureMongoUri(process.env.MONGODB_URI);
// Authenticated local replicas share the same explicit loopback and database checks.
const localUri = process.env.MONGODB_URI?.replace(/^mongodb:\/\/[^/\s@]+@/, "mongodb://");
if (db.databaseName !== "goc_e2e" || process.env.ZEN_TEST_DB !== "goc_e2e" ||
    !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/goc_e2e(\?|$)/.test(localUri))
  throw Error("Explicit local goc_e2e URI, MONGODB_DB and ZEN_TEST_DB required");

if (import.meta.main) {
  if (!out || (reference && resolve(out) === resolve(reference))) throw Error("Use a new output directory");
  await mkdir(out, { recursive: true });
  await writeFile(out + "/index.md", "", { flag: "wx" });
  const vector = (await products.findOne({ _id: "P4" }, { projection: { embedding2: 1 } }))?.embedding2;
  if (vector?.length !== 768) throw Error("Seed products and search indexes first");
  const server = childProcess.spawn(process.execPath, ["--import=./e2e/haiku-fixture.mjs",
    "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "4487"], {
    stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", APP_URL: base, BASELINE_VECTOR: JSON.stringify(vector),
      STRIPE_SECRET_KEY: "sk_test_fixture", STRIPE_WEBHOOK_SECRET: "whsec_fixture", ANTHROPIC_API_KEY: "fixture",
      ZEN_CATALOGUE_QA: "1", ZEN_TEXT_EDITS: "1", ZEN_INLINE_EDITS: "1" },
  });
  let browser;
  try {
    for (let i = 0; i < 60; i++) {
      await delay(250);
      if (server.exitCode !== null) throw Error("Server exited");
      if (await fetch(base, { redirect: "error" }).then(r => r.ok).catch(() => false)) break;
    }

    await writeFile(out + "/index.md", "# Studio migration baseline\n\n" +
      "Run from the repository root with a seeded local goc_e2e and both search indexes ready. " +
      "Use the same data and Chromium version for both runs.\n\n" +
      "    export MONGODB_DB=goc_e2e ZEN_TEST_DB=goc_e2e MONGODB_URI='mongodb://127.0.0.1:47831/goc_e2e?replicaSet=exam75'\n" +
      "    flock /tmp/zen-heavy.lock sh -ec 'pnpm build && node scripts/baseline.mjs /tmp/zen-candidate /tmp/zen-baseline-9ba2252'\n\n" +
      "Adjust the local URI as needed. Omit the final argument to create a reference. " +
      "The planner, photo, QA and embedding providers use fixtures. Stripe stops before payment. " +
      "The browser clock is fixed, motion reduced, images decoded and fonts loaded. " +
      "Volatile timestamps and race SKU are normalized for comparison. The test database keeps short-lived Studio cache entries until TTL expiry.\n\n" +
      "| Stem | Route | State | Locale | Theme | Width | File |\n|---|---|---|---|---|---:|---|\n");
    const changes = [];
    for (const lang of ["vi", "en"]) for (const width of [390, 1440]) for (const theme of ["light", "dark"]) {
      const height = width === 390 ? 844 : 900;
      // Native pickers position themselves against the physical screen.
      browser = await chromium.launch({ proxy: fixtureBrowserProxy, args: ["--screen-info={" + width + "x" + height + "}",
        "--disable-partial-raster", "--disable-gpu", "--run-all-compositor-stages-before-draw"] });
      const context = await browser.newContext({ serviceWorkers: "block", viewport: { width, height },
        locale: lang === "en" ? "en-GB" : "vi-VN", timezoneId: "Asia/Ho_Chi_Minh", colorScheme: theme, reducedMotion: "reduce" });
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date(instant));
      page.setDefaultTimeout(12000);
      await capture(page, lang, width, theme, changes);
      await browser.close();
    }
    if (reference) await writeFile(out + "/diff.md", "# Pixel comparison against " + reference + "\n\n" +
      changes.filter(c => c.count).length + " of " + changes.length + " changed. Counts use exact RGBA equality.\n\n" +
      "| File | Changed pixels |\n|---|---:|\n" + changes.map(c => "| [" + c.file + "](" + c.file + ") | " + c.count + " |").join("\n") + "\n");
  } finally {
    server.kill();
    await browser?.close();
    await client.close();
  }
}

async function compare(file, current) {
  const previous = await readFile(reference + "/" + file).catch(e => { if (e.code !== "ENOENT") throw e; });
  if (!previous) return "Missing reference";
  if (previous.equals(current)) return 0;
  const decode = bytes => sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [a, b] = await Promise.all([decode(previous), decode(current)]);
  if (a.info.width !== b.info.width || a.info.height !== b.info.height)
    return [a, b].map(i => i.info.width + "×" + i.info.height).join(" → ");
  let count = 0;
  for (let i = 0; i < a.data.length; i += 4) if (a.data.readUInt32LE(i) !== b.data.readUInt32LE(i)) count++;
  return count;
}

async function capture(page, lang, width, theme, changes) {
  const en = lang === "en";
  const find = selector => page.locator(selector);
  async function visit(path) {
    const url = new URL(path, base);
    url.searchParams.set("lang", lang);
    url.searchParams.set("theme", theme);
    const response = await page.goto(url.href);
    if (!response.ok() || page.url() !== url.href) throw Error("Unexpected response for " + url);
    await find("main").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
  }
  async function settleForm(selector) {
    await find(selector).evaluate(async form => {
      await Promise.all([...document.fonts].map(face => face.load()));
      const display = form.style.display;
      form.style.display = "none";
      void form.offsetHeight;
      form.style.display = display;
    });
  }
  async function shot(stem, state, target) {
    const file = lang + "/" + stem + "-" + width + "-" + theme + ".png";
    await page.mouse.move(0, 0);
    await page.evaluate(async selector => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => {
        if (img.loading === "lazy") img.loading = "eager";
        return img.decode();
      }));
      if (selector) document.querySelector(selector).scrollIntoView({ behavior: "instant", block: "start" });
      // Preserve the layout and text length of changing server values.
      for (const node of document.querySelectorAll(".market p, .purchase-cart-summary p")) {
        for (const text of node.childNodes) if (text.nodeType === 3) text.data = text.data
          .replace(/race-\d{13}-[a-f0-9-]{36}/g, "race-1797224400000-12345678-1234-4000-8000-123456789abc")
          .replace(/\b\d\d:\d\d(:\d\d)?\b/g, (_, seconds) => seconds ? "12:00:00" : node.closest(".market") ? "12:00" : "12:45");
      }
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, target);
    // Settle hydration, focus and layer promotion before rasterizing borders.
    await delay(200);
    const png = await page.screenshot({ path: out + "/" + file, fullPage: stem === "admin-full-report",
      animations: "disabled", caret: "hide" });
    if (contrast) await contrast.measure(page, out, file);
    const count = reference ? await compare(file, png) : 0;
    changes.push({ file, count });
    console.log(file, count);
    await appendFile(out + "/index.md", "| " + [stem, page.url().slice(base.length), state, lang, theme, width,
      "[" + file + "](" + file + ")"].join(" | ") + " |\n");
  }

  const buyer = randomUUID();
  const accounts = [];
  async function login(role, _id = randomUUID()) {
    const token = randomUUID();
    const session = createHash("sha256").update(token).digest("hex");
    await users.insertOne({ _id, role, session, email: _id + "@example.test", expires: new Date(Date.now() + 600000) });
    accounts.push({ _id, session });
    await page.context().addCookies([{ url: base, name: "zen", value: token }]);
  }
  try {
    await visit("/");
    await find("[data-zen-photo-ready=true]").waitFor({ state: "attached" });
    await shot("guest-home", "Sample desk");
    await page.getByRole("button", { name: en ? "Sign in" : "Đăng nhập", exact: true }).click();
    await find(".account-dialog[open]").waitFor();
    await shot("guest-login", "Sign-in dialog");
    await find("[name=email]").fill("invalid@example.test");
    await find("[name=password]").fill("invalid-password");
    await find("[value=login]").click();
    await find("#signin-error").waitFor();
    await shot("guest-login-invalid", "Invalid credentials");
    if (!studioOnly) {
      await visit("/catalogue");
      await shot("guest-catalogue", "Browse");
      await page.getByRole("button", { name: en ? "Ask zen" : "Hỏi zen", exact: true }).click();
      await shot("guest-assistant", "Assistant sign-in", '[data-slot="sheet-content"]');
      await page.keyboard.press("Escape");
      await visit("/products/G0");
      await shot("guest-product", "G0");
      await visit("/products/G0?with=G4");
      await shot("guest-compare", "G0 and G4");
    }
    await login("buyer", buyer);
    if (!studioOnly) {
      await visit("/catalogue?category=mouse");
      await shot("buyer-catalogue", "Mouse grid");
      const citations = [];
      for (const product of await products.find({ category: "mouse" }, { projection: noVectors }).sort({ _id: 1 }).limit(2).toArray()) {
        const { _id, category, attributes, name, images, variants } = product;
        const { sku, price } = variants[0];
        const { available } = await inventory.findOne({ _id: sku });
        citations.push({ _id, category, attributes, name, image: images[0], seller: (await sellers.findOne({ _id: product.seller })).name,
          variants: [{ sku, price, available }] });
    }
    await page.route("**/api/assistant/chat", route => route.fulfill({ contentType: "text/event-stream", body:
      `event: delta\ndata: ${JSON.stringify({ text: en ? "Here are matching products." : "Đây là các sản phẩm phù hợp." })}\n\nevent: products\ndata: ${JSON.stringify({ items: citations })}\n\nevent: done\ndata: {}\n\n` }));
    await page.getByRole("button", { name: en ? "Ask zen" : "Hỏi zen", exact: true }).click();
    await page.getByLabel(en ? "Question" : "Câu hỏi", { exact: true }).fill(en ? "Mouse prices and SKUs?" : "Giá và mã sản phẩm của chuột?");
    await page.getByRole("button", { name: en ? "Send question" : "Gửi câu hỏi" }).click();
    await page.getByRole("dialog").getByRole("link").first().waitFor();
    await shot("buyer-catalogue-answered", "Answer with product cards", '[data-slot="sheet-content"]');
    }
    await visit("/");
    await find("[data-zen-photo-ready=true]").waitFor({ state: "attached" });
    await find("#set-edit-text").waitFor();
    // First layout of a textarea can retain fallback font metrics even after fonts.ready.
    await settleForm("#set-edit-text");
    await shot("after/buyer-studio", "Desk editor", width === 390 ? ".studio-g-assistant" : undefined);
    await find("#set-edit-text").fill("fixture style");
    await find(".studio-g-submit-edit").click();
    await find("#desk-plan-title").waitFor();
    await shot("after/buyer-proposal", "Style proposal", width === 390 ? "#desk-plan-title" : undefined);
    await find(".studio-reasons").click();
    await find(".studio-reasons-dialog[open]").waitFor();
    await shot("after/buyer-alternatives", "Other options");
    await visit("/");
    await find("[data-zen-photo-ready=true]").waitFor({ state: "attached" });
    await page.getByRole("button", { name: en ? "Cart" : "Giỏ hàng", exact: true }).click();
    await find(".cart-empty .buy").waitFor();
    await shot("buyer-cart-modal", "Open cart before adding");
    await page.keyboard.press("Escape");
    await page.getByRole("slider").press("End");
    await find("[data-zen-buy-set]").click();
    await expect(find(".buyer-bag[open]")).toContainText("UTC+7");
    await shot("buyer-stripe-handoff", "Set added before test checkout");
    if (!studioOnly) {
      await visit("/cart");
      await find(".purchase-cart-summary").waitFor();
      await shot("buyer-cart", "Cart summary");
      await visit("/orders");
      await shot("buyer-orders-empty", "No orders");
      const id = "b0123456-1234-4000-8000-123456789abc";
      const { lines } = await carts.findOne({ _id: buyer });
      await orders.insertOne({ _id: id, buyer, lines, state: "shipped", created: new Date("2026-12-01T02:00Z"),
        total: lines.reduce((sum, item) => sum + item.price * item.qty, 0) });
      await visit("/orders");
      await shot("buyer-orders", "Shipped order");
      await visit("/orders/" + id);
      await shot("buyer-receipt", "Shipped receipt");
      await find(".purchase-total [data-slot=collapsible-trigger]").click();
      await shot("buyer-receipt-expanded", "Full receipt ID");
    }
    const uploads = [["", "public/desk.webp"]];
    if (contrast) uploads.push(...await contrast.photos());
    for (const [suffix, photo] of uploads) {
      await visit("/");
      await find("[data-zen-photo-ready=true]").waitFor({ state: "attached" });
      await find("input[type=file]").setInputFiles(photo);
      await find(".studio-g-review textarea").first().waitFor();
      // The upload replaces the desk in place. Lay out labels again with loaded fonts.
      await settleForm(".studio-g-review");
      await shot("buyer-upload" + suffix, "Photo label review");
      await find(".studio-g-review textarea").first().fill("fixture search outage");
      await page.getByRole("button", { name: en ? "Save and match" : "Lưu và phối", exact: true }).click();
      await find(".studio-g-review [role=alert]").waitFor();
      await shot("buyer-upload-recovery" + suffix, "Search failure and retry", ".studio-g-review");
    }

    if (studioOnly) return;
    await login("seller", "U3");
    await visit("/seller/inventory");
    await shot("seller-inventory", "Stock list");
    await find(".shop-list summary.shop-trigger").nth(1).click();
    await shot("seller-inventory-expanded", "Second product open", ".shop-list [data-slot=accordion-item]:nth-child(2)");
    await visit("/seller/orders");
    await shot("seller-orders", "Shop orders");

    await login("admin");
    await visit("/admin?end=2026-12-13");
    await shot("after/admin-report", "Week ending 13 December");
    await page.getByRole("checkbox").check();
    await find("#week-end").focus();
    await shot("after/admin-week-picker", "Week input focused with exclusion");
    await find(".market-date input[name=end]").click();
    await delay(150); // Allow the native calendar surface to finish opening.
    await shot("admin-calendar", "Open native calendar");
    await page.keyboard.press("Escape");
    await find("#mongodb-evidence form button").first().click();
    await expect(find(".market-readout")).toContainText("$rankFusion");
    await find("#mongodb-evidence form button").nth(1).click();
    await expect(find(".market-race strong")).toContainText(en ? "Successful 1" : "Thành công 1");
    await shot("admin-evidence", "Index and reservation checks", "#mongodb-evidence");
    await shot("admin-seller-explain", "Seller query plan", ".market-cursor-plan");
    await find("#market-search-example").selectOption("lamp");
    await find(".market-search button").click();
    await expect(find(".market-rankings li")).toHaveCount(6);
    await shot("admin-evidence-expanded", "Keyword and hybrid rankings", ".market-search");
    await shot("admin-full-report", "All evidence expanded");
  } finally {
    for (const _id of await scenes.distinct("_id", { buyer })) {
      if (/^[a-f0-9-]{36}$/.test(_id)) await rm(".photos/" + _id, { force: true });
    }
    await scenes.deleteMany({ buyer });
    await orders.deleteOne({ buyer, state: "shipped" });
    await carts.deleteOne({ _id: buyer });
    for (const account of accounts) {
      if (account._id !== "U3") await usage.deleteMany({ buyer: account._id });
      await users.deleteOne(account);
    }
  }
}
