import { chromium, expect, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

type Role = "guest" | "buyer" | "seller" | "admin";
const account = { buyer: "u21", seller: "u1", admin: "u0" };
const directory = resolve(process.env.VIDEO_WORK_DIR ?? "video/.work");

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

export async function take(id: string, role: Role, shoot: (page: Page, click: (el: Locator) => Promise<void>, timed: (name: string, run: () => Promise<void>) => Promise<void>) => Promise<void>, { stripe = false, catalogue = false } = {}) {
  const main = localOrigin(process.env.VIDEO_APP_URL ?? "http://127.0.0.1:4428");
  const baseURL = stripe ? localOrigin(process.env.VIDEO_STRIPE_URL ?? "http://127.0.0.1:4679") : main;
  const route = localRoute(catalogue ? (process.env.VIDEO_CATALOGUE_ROUTE ?? "/catalogue")
    : role === "seller" || role === "admin" ? "/" : (process.env.VIDEO_STUDIO_ROUTE ?? "/"), baseURL);
  const options = { baseURL, viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: "reduce" as const };
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const markers: ({ type: "click"; time: number; x: number; y: number } | { type: "wait"; name: string; start: number; end: number; cut: boolean })[] = [];
  const browser = await chromium.launch();
  let cookies: Awaited<ReturnType<import("@playwright/test").BrowserContext["cookies"]>> = [];
  try {
    if (role !== "guest") {
      const password = process.env[`SEED_${role.toUpperCase()}_PASSWORD`];
      if (!password) throw Error(`Seed password for ${role} is required`);
      const login = await browser.newContext({ ...options, baseURL: main });
      const checkLogin = monitor(login);
      const page = await login.newPage();
      page.setDefaultTimeout(12000);
      await page.goto("/");
      await expect(page.locator(".tools")).toBeVisible();
      await expect(async () => {
        const dialog = page.locator("dialog[open]");
        if (!(await dialog.count())) {
          await page.getByRole("button", { name: "Đăng nhập", exact: true }).first().click({ timeout: 3000 });
        }
        await expect(dialog).toHaveCount(1, { timeout: 750 });
      }).toPass({ timeout: 10000 });
      await page.locator("[name=email]").fill(account[role] + "@zen.example");
      await page.locator("[name=password]").fill(password);
      await page.locator("[value=login]").click();
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      cookies = await login.cookies();
      if (!cookies.some(({ name }) => name === "zen")) throw Error("Seed sign-in failed");
      await login.close();
      checkLogin();
    }
  } finally {
    await browser.close();
  }
  const profile = await mkdtemp(directory + "/" + role + "-");
  try {
    const context = await chromium.launchPersistentContext(profile, {
      ...options, recordVideo: { dir: profile, size: options.viewport }, headless: true,
    });
    const checkTake = monitor(context);
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(10000);
    const file = page.video();
    const time = () => Math.round(performance.now() - start);
    const start = performance.now();
    try {
      await context.addCookies(cookies);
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
    await rm(profile, { recursive: true, force: true });
  }
}

export async function photo(page: Page, timed: Parameters<Parameters<typeof take>[2]>[2]) {
  if (!process.env.ANTHROPIC_API_KEY) throw Error("Live photo requires local AI configuration");
  await timed("photo-labels", async () => {
    const picker = page.getByLabel("Ảnh bàn", { exact: true });
    await expect(picker).toHaveAttribute("data-zen-photo-ready", "true");
    await picker.setInputFiles("public/desk.webp");
    await expect(page.locator("fieldset textarea").first()).toBeVisible({ timeout: 60_000 });
  });
}
