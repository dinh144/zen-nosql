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
