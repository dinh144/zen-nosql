import { chromium, expect, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { fixtureBrowserProxy } from "../../e2e/fixture-network.mjs";
import { users } from "../../lib/db.ts";

type Role = "guest" | "buyer" | "seller" | "admin";
const account = { buyer: "U21", seller: "U1", admin: "U0" };
const directory = resolve(process.env.VIDEO_WORK_DIR ?? "video/.work");
const disclosures: Record<string, string> = {
  "02-photo": "Nhận dạng giả lập · Véc-tơ cố định",
  "03-edits": "Đề xuất từ văn bản giả lập",
  "04-catalogue": "Phản hồi trợ lý giả lập · Giỏ hàng thử nghiệm",
  "04-image": "Tìm bằng véc-tơ cố định · Không đo độ liên quan",
  "06-stripe": "Thanh toán thử · Không gửi sang Stripe",
  "08-admin": "Hạng và điểm nhánh ngữ nghĩa mô phỏng · Không phải số liệu live",
};

function localOrigin(value: string) {
  const url = new URL(value);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) throw Error("Use a loopback app origin");
  return url.origin;
}

function localRoute(route: string, origin: string) {
  const url = new URL(route, origin);
  if (!route.startsWith("/") || url.origin !== origin) throw Error("Use a local capture route starting with /");
  return url.pathname + url.search + url.hash;
}

function monitor(context: BrowserContext) {
  const errors = new Set<string>();
  context.on("response", (response) => {
    if (response.status() < 400) return;
    const url = new URL(response.url());
    const message = `HTTP ${response.status()} ${response.request().method()} ${url.origin}${url.pathname}`;
    errors.add(message);
    console.error(message);
  });
  return () => expect([...errors], "Capture HTTP errors").toEqual([]);
}

export async function take(id: string, role: Role, shoot: (page: Page, click: (el: Locator) => Promise<void>, timed: (name: string, run: () => Promise<void>) => Promise<void>) => Promise<void>, { stripe = false, catalogue = false, startPath }: { stripe?: boolean; catalogue?: boolean; startPath?: string } = {}) {
  const main = localOrigin(process.env.VIDEO_APP_URL ?? "http://127.0.0.1:4428");
  const baseURL = stripe ? localOrigin(process.env.VIDEO_STRIPE_URL ?? "http://127.0.0.1:4679") : main;
  const route = localRoute(startPath ?? (catalogue ? (process.env.VIDEO_CATALOGUE_ROUTE ?? "/catalogue")
    : (process.env.VIDEO_STUDIO_ROUTE ?? "/?studio=1")), baseURL);
  const options = { baseURL, proxy: fixtureBrowserProxy, serviceWorkers: "block" as const, colorScheme: "light" as const, locale: "vi-VN", viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: "reduce" as const };
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const markers: ({ type: "click"; time: number; x: number; y: number } | { type: "wait"; name: string; start: number; end: number; cut: boolean })[] = [];
  const profile = await mkdtemp(directory + "/" + role + "-");
  let restoreSession: (() => Promise<unknown>) | undefined;
  try {
    const token = role === "guest" ? undefined : randomBytes(32).toString("hex");
    if (role !== "guest" && token) {
      const _id = account[role];
      const session = createHash("sha256").update(token).digest("hex");
      const previous = await users.findOneAndUpdate({ _id, role }, { $set: { session, expires: new Date(Date.now() + 300000) } },
        { projection: { session: 1, expires: 1 } });
      if (!previous) throw Error(`Missing seeded ${role} in goc_e2e`);
      restoreSession = () => users.updateOne({ _id, session }, [{ $set: {
        session: previous.session ?? "$$REMOVE", expires: previous.expires ?? "$$REMOVE",
      } }]);
    }
    const context = await chromium.launchPersistentContext(profile, {
      ...options, recordVideo: { dir: profile, size: options.viewport }, headless: true,
    });
    const checkTake = monitor(context);
    await context.addInitScript(({ detail }) => {
      document.addEventListener("DOMContentLoaded", () => {
        const label = document.createElement("div");
        label.textContent = `DEMO CỤC BỘ${detail ? `  /  ${detail}` : ""}`;
        label.style.cssText = "position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;background:#17292c;color:#fff;border-radius:0 0 10px 10px;padding:9px 17px;font:600 18px system-ui";
        document.body.append(label);
      }, { once: true });
    }, { detail: disclosures[id] });
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(10000);
    const file = page.video();
    const time = () => Math.round(performance.now() - start);
    const start = performance.now();
    try {
      if (token) await context.addCookies([{ name: "zen", value: token, url: baseURL, httpOnly: true }]);
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      await shoot(page, async (el) => {
        await el.scrollIntoViewIfNeeded();
        const box = await el.boundingBox();
        if (!box) throw Error("Click marker has no visible target");
        markers.push({ type: "click", time: time(), x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) });
        await el.click();
      }, async (name, run) => {
        const start = time();
        await run();
        const end = time();
        markers.push({ type: "wait", name, start, end, cut: end - start > 8000 });
      });
      // A deliberate dwell preserves the last observation for the edit.
      await page.waitForTimeout(2200);
      await page.screenshot({ path: profile + "/last.png" });
    } finally {
      await context.close();
      checkTake();
    }
    if (!file) throw Error("Playwright did not record this take");
    await rename(await file.path(), directory + "/" + id + ".webm");
    await rename(profile + "/last.png", directory + "/" + id + ".png");
    await writeFile(directory + "/" + id + ".json", JSON.stringify(markers, null, 2));
  } finally {
    try { await restoreSession?.(); }
    finally { await rm(profile, { recursive: true, force: true }); }
  }
}

export async function photo(page: Page, timed: Parameters<Parameters<typeof take>[2]>[2]) {
  if (process.env.ZEN_E2E_FIXTURE_HAIKU !== "1") throw Error("Fixture only");
  await timed("photo-labels", async () => {
    const picker = page.locator("input[type=file]");
    await expect(picker).toHaveAttribute("data-zen-photo-ready", "true");
    await picker.setInputFiles("public/desk.webp");
    await expect(page.locator(".studio-g-review textarea").first()).toBeVisible({ timeout: 60_000 });
  });
}
