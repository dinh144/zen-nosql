import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { users } from "../lib/db.ts";
import { passwordHash } from "../lib/password.ts";

test("guests can preview Studio and register from the landing page, buyers return to Studio", async ({ page, email }) => {
  const { AxeBuilder } = await import("@axe-core/playwright");
  test.setTimeout(90000);
  for (const lang of ["vi", "en"]) for (const theme of ["dark", "light"]) for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/?lang=${lang}&theme=${theme}`);
    await expect(page.locator(".landing h1")).toContainText(lang === "en" ? "Your desk" : "Góc làm việc");
    await expect(page.locator(".landing picture img")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await new AxeBuilder({ page }).analyze()).violations.map(issue => issue.id)).toEqual([]);
  }
  await page.getByRole("link", { name: "Try a sample desk" }).click();
  await expect(page.locator(".studio-g")).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  const dialog = page.getByRole("dialog");
  const password = crypto.randomUUID();
  await dialog.locator("[name=email]").fill(email);
  await dialog.locator("[name=password]").fill(password);
  await dialog.locator("[name=confirmation]").fill(password);
  await dialog.locator("[value=register]").click();
  await expect(page.locator(".studio-g")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Tài khoản", exact: true })).toBeVisible();
});

for (const width of [1440, 390]) for (const theme of ["light", "dark"]) {
  test(`account lifecycle for all roles at ${width} in ${theme}`, async ({ page, email }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const password = crypto.randomUUID();
    const staff = (["admin", "seller"] as const).map(role => ({ role, _id: crypto.randomUUID(), email: role + email }));
    const hash = await passwordHash(password);
    try {
      await users.insertMany(staff.map(account => ({ ...account, hash })));
      for (const account of [{ role: "buyer", email }, ...staff]) {
        const open = async () => {
          await page.goto(`/catalogue?lang=vi&theme=${theme}`);
          await page.getByRole("button", { name: "Đăng nhập", exact: true }).first().click();
          const dialog = page.locator("dialog[open]");
          await dialog.locator("[name=email]").fill(account.email);
          return dialog;
        };
        const signOut = async () => {
          if (width === 390 && account.role !== "buyer")
            await page.getByRole("button", { name: "Bật/tắt thanh điều hướng" }).click();
          await page.getByRole("button", { name: "Đăng xuất" }).click();
          await expect(page.getByRole("button", { name: "Đăng nhập", exact: true }).first()).toBeVisible();
        };
        if (account.role === "buyer") {
          const create = await open();
          await create.locator("[data-register]").click();
          await expect(create.getByText(/10 đến 128/)).toBeVisible();
          await create.locator("[name=password]").fill(password);
          await create.locator("[name=confirmation]").fill(password);
          await create.locator("[value=register]").click();
          await signOut();
        }
        const dialog = await open();
        await dialog.locator("[name=password]").fill(crypto.randomUUID());
        await dialog.locator("[value=login]").click();
        await expect(dialog.getByRole("alert")).toHaveText("Email hoặc mật khẩu không đúng.");
        await dialog.locator("[name=password]").fill(password);
        await dialog.locator("[value=login]").click();
        await expect(dialog).toHaveCount(0);
        await expect(page).toHaveURL(new RegExp(account.role === "seller" ? "/seller/inventory" : account.role === "admin" ? "/admin" : "/catalogue"));
        await signOut();
      }
    } finally {
      await users.deleteMany({ _id: { $in: staff.map(account => account._id) } });
    }
  });
}

test("buyer session cookie and server session end together", async ({ page, email }) => {
  const password = crypto.randomUUID();
  await page.goto("/");
  for (const mode of ["register", "login"]) {
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    if (mode === "register") {
      await page.locator("[data-register]").click();
      await page.locator("[name=confirmation]").fill(password);
    }
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(password);
    await page.locator("[name=email]").evaluate(input => {
      const role = document.createElement("input");
      role.type = "hidden";
      role.name = "role";
      role.value = "admin";
      input.closest("form")!.append(role);
    });
    await page.locator("[value=" + mode + "]").click();
    await page.getByRole("button", { name: "Tài khoản", exact: true }).click();
    const cookie = (await page.context().cookies()).find(c => c.name === "zen");
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", secure: page.url().startsWith("https:"), path: "/" });
    expect(await users.countDocuments({ email, role: "buyer", session: { $exists: true } })).toBe(1);
    await page.getByRole("button", { name: "Đăng xuất" }).click();
    await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
    expect((await page.context().cookies()).some(c => c.name === "zen")).toBe(false);
    expect(await users.countDocuments({ email, $or: [{ session: { $exists: true } }, { expires: { $exists: true } }] })).toBe(0);
  }
});

test("Studio applies the system palette before hydration and restores focus after invalid login", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.route("**/_next/static/**/*.js", route => route.abort());
  await page.goto("/?studio=1&lang=en");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".studio-g")).toHaveCSS("color", "rgb(255, 250, 240)");
  await page.unrouteAll();
  await page.reload();
  const login = page.getByRole("banner").getByRole("button", { name: "Sign in", exact: true });
  await login.click();
  const modal = page.getByRole("dialog", { name: "Sign in" });
  await expect(modal).toBeVisible();
  const { AxeBuilder } = await import("@axe-core/playwright");
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  await modal.locator("[name=email]").fill("invalid@example.test");
  await modal.locator("[name=password]").fill("invalid-password");
  await modal.locator("[value=login]").click();
  await expect(modal.getByRole("alert")).toBeVisible();
  await expect(modal.getByLabel("Email")).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(login).toBeFocused();
});

test.describe("native account submission", () => {
  test.use({ javaScriptEnabled: false });
  test("registers a buyer without hydration", async ({ page, email }) => {
    await page.goto("/?lang=en&offer=G4");
    const form = page.locator(".studio-no-script");
    await form.locator("[name=email]").fill(email);
    await form.locator("[name=password]").fill(crypto.randomUUID());
    await form.locator("[value=login]").click();
    await expect(form.getByRole("alert")).toBeVisible();
    expect(new URL(page.url()).search).toBe("?lang=en&offer=G4&invalid=credentials");
    await form.getByRole("link", { name: "Create account" }).click();
    const password = crypto.randomUUID();
    await form.locator("[name=email]").fill(email);
    await form.locator("[name=password]").fill(password);
    await form.locator("[name=confirmation]").fill(password);
    await form.locator("[value=register]").click();
    await expect(form).toHaveCount(0);
    expect(new URL(page.url()).search).toBe("?lang=en&offer=G4");
    expect(await users.countDocuments({ email, role: "buyer" })).toBe(1);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(form).toBeVisible();
    expect(new URL(page.url()).search).toBe("?lang=en&offer=G4");
    expect((await page.context().cookies()).some(c => c.name === "zen")).toBe(false);
  });
});

test("a closed login attempt cannot mark a new dialog invalid", async ({ page }) => {
  await page.goto("/?studio=1&lang=en");
  const login = page.getByRole("banner").getByRole("button", { name: "Sign in", exact: true });
  await login.click();
  await page.locator("[name=email]").fill("invalid@example.test");
  await page.locator("[name=password]").fill("invalid-password");
  const response = page.waitForResponse(r => !!r.request().headers()["next-action"]);
  await page.route("**/?studio=1&lang=en", async route => {
    const result = await route.fetch();
    await page.keyboard.press("Escape");
    await expect(login).toBeFocused();
    await login.click();
    await expect(page.locator("[name=email]")).toHaveValue("");
    await route.fulfill({ response: result });
  }, { times: 1 });
  await page.locator("[value=login]").click();
  await (await response).finished();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveCount(0);
});

test("a late sign-in cannot upload a newly selected photo", async ({ page, email }) => {
  await page.goto("/?studio=1&lang=en");
  const picker = page.locator("[data-zen-photo-ready=true]");
  await picker.setInputFiles("public/desk.webp");
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(crypto.randomUUID());
  const pending = Promise.withResolvers<import("@playwright/test").Route>();
  await page.route("**/?studio=1&lang=en", pending.resolve, { times: 1 });
  await page.locator("[data-register]").click();
  await page.locator("[name=confirmation]").fill(await page.locator("[name=password]").inputValue());
  await page.locator("[value=register]").click();
  const route = await pending.promise;
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await picker.setInputFiles("public/desk.webp");
  await expect(page.getByRole("dialog")).toBeVisible();
  const actions: string[] = [];
  page.on("request", request => {
    if (request.headers()["next-action"]) actions.push(request.method());
  });
  await route.continue();
  await expect(page.getByRole("button", { name: "Account", exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(actions).toEqual([]);
  await expect(page.locator(".studio-g-review")).toHaveCount(0);
});
