import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { users } from "../lib/db.ts";

test("buyer session cookie and server session end together", async ({ page, email }) => {
  const password = crypto.randomUUID();
  await page.goto("/");
  for (const mode of ["register", "login"]) {
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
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
  await page.goto("/?lang=en");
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
    expect(new URL(page.url()).search).toBe("?lang=en&offer=G4&invalid=1");
    await form.locator("[name=email]").fill(email);
    await form.locator("[name=password]").fill(crypto.randomUUID());
    await form.locator("[value=register]").click();
    await expect(form).toHaveCount(0);
    expect(new URL(page.url()).search).toBe("?lang=en&offer=G4");
    expect(await users.countDocuments({ email, role: "buyer" })).toBe(1);
  });
});

test("a closed login attempt cannot mark a new dialog invalid", async ({ page }) => {
  await page.goto("/?lang=en");
  const login = page.getByRole("banner").getByRole("button", { name: "Sign in", exact: true });
  await login.click();
  await page.locator("[name=email]").fill("invalid@example.test");
  await page.locator("[name=password]").fill("invalid-password");
  const response = page.waitForResponse(r => !!r.request().headers()["next-action"]);
  await page.route("**/?lang=en", async route => {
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
