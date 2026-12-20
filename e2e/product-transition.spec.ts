import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");

for (const [lang, theme] of [["en", "light"], ["vi", "dark"]]) {
  test(`product navigation preserves ${lang} and ${theme}`, async ({ page }) => {
    await page.goto(`/catalogue?lang=${lang}&theme=${theme}`);
    await page.evaluate(() => {
      window.addEventListener("pageswap", (event) => {
        sessionStorage.setItem("u2-transition", String(!!(event as PageSwapEvent).viewTransition));
      });
    });
    const card = page.locator(".browse-card").first();
    const href = await card.getAttribute("href");
    if (process.env.ZEN_U2_SHOTS) await page.screenshot({ path: `${process.env.ZEN_U2_SHOTS}/catalogue-${lang}-${theme}.png` });
    await card.focus();
    await expect(card).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/products/.*lang=${lang}.*theme=${theme}|/products/.*theme=${theme}.*lang=${lang}`));
    expect(new URL(page.url()).pathname).toBe(new URL(href!, page.url()).pathname);
    await expect(page.locator(".offer-grid article").first()).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("u2-transition"))).toBe("true");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    if (process.env.ZEN_U2_SHOTS) await page.screenshot({ path: `${process.env.ZEN_U2_SHOTS}/detail-${lang}-${theme}.png` });
  });
}

test("reduced motion and missing transition support retain navigation", async ({ page }) => {
  for (const fallback of ["reduced", "unsupported"]) {
    await page.emulateMedia({ reducedMotion: fallback === "reduced" ? "reduce" : "no-preference" });
    await page.addInitScript((disable) => {
      if (disable) Object.defineProperty(document, "startViewTransition", { value: undefined });
    }, fallback === "unsupported");
    await page.goto("/catalogue?lang=en&theme=light");
    await page.evaluate(() => { (window as Window & { u2Marker?: boolean }).u2Marker = true; });
    const card = page.locator(".browse-card").first();
    await card.click();
    await expect(page).toHaveURL(/\/products\//);
    await expect(page.locator(".offer-grid article").first()).toBeVisible();
    expect(await page.evaluate(() => (window as Window & { u2Marker?: boolean }).u2Marker)).toBe(true);
  }
});
