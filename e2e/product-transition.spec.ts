import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test.skip(process.env.ZEN_CATALOGUE_QA !== "1", "Catalogue disabled");

test("decodes an already-present destination without further mutations", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/catalogue?lang=en&theme=light");
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((update: ViewTransitionUpdateCallback) => {
      const transition = start(async () => {
        while (!document.querySelector(".offer-grid > :first-child > img")) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        const Observer = window.MutationObserver;
        window.MutationObserver = class extends Observer {
          observe() {}
        };
        try {
          return update();
        } finally {
          window.MutationObserver = Observer;
        }
      });
      void transition.finished.then(() => { document.documentElement.dataset.finished = "true"; });
      return transition;
    }) as Document["startViewTransition"];
  });
  await page.locator(".browse-card").first().click();
  await expect(page.locator("html")).toHaveAttribute("data-finished", "true", { timeout: 2500 });
  await expect(page.locator(".offer-grid article").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("waits for a delayed destination image before the named snapshot", async ({ page }) => {
  await page.goto("/catalogue?lang=en&theme=light");
  const imageUrl = await page.locator(".browse-card img").first().evaluate((image: HTMLImageElement) => image.currentSrc);
  let delayed = false;
  await page.route(imageUrl, async (route) => {
    delayed = true;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((...args: Parameters<Document["startViewTransition"]>) => {
      const transition = start(...args);
      void transition.ready.then(() => {
        const image = document.querySelector<HTMLImageElement>(".offer-grid > :first-child > img");
        document.documentElement.dataset.snapshot = JSON.stringify({
          loaded: !!image?.complete && image.naturalWidth > 0,
          animation: getComputedStyle(document.documentElement, "::view-transition-new(zen-product)").animationName,
        });
      });
      return transition;
    }) as Document["startViewTransition"];
  });
  await page.locator(".browse-card").first().click();
  await expect.poll(() => delayed).toBe(true);
  await expect.poll(() => page.locator("html").getAttribute("data-snapshot")).not.toBe(null);
  const snapshot = JSON.parse((await page.locator("html").getAttribute("data-snapshot"))!);
  expect(snapshot.loaded).toBe(true);
  expect(snapshot.animation).not.toBe("none");
});

test("failed destination decode skips the transition without blocking navigation", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/catalogue?lang=en&theme=light");
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      return this.closest(".offer-grid") ? Promise.reject(new Error("decode failed")) : decode.call(this);
    };
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((...args: Parameters<Document["startViewTransition"]>) => {
      const transition = start(...args);
      void transition.finished.then(() => { document.documentElement.dataset.finished = "true"; });
      const skip = transition.skipTransition.bind(transition);
      transition.skipTransition = () => { document.documentElement.dataset.skipped = "true"; skip(); };
      return transition;
    }) as Document["startViewTransition"];
  });
  await page.locator(".browse-card").first().click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.locator(".offer-grid article").first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-skipped", "true");
  await expect(page.locator("html")).toHaveAttribute("data-finished", "true");
  expect(errors).toEqual([]);
});

test("a stalled destination decode times out and keeps navigation", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/catalogue?lang=en&theme=light");
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      return this.closest(".offer-grid") ? new Promise(() => {}) : decode.call(this);
    };
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((...args: Parameters<Document["startViewTransition"]>) => {
      const transition = start(...args);
      void transition.finished.then(() => { document.documentElement.dataset.finished = "true"; });
      const skip = transition.skipTransition.bind(transition);
      transition.skipTransition = () => { document.documentElement.dataset.skipped = "true"; skip(); };
      return transition;
    }) as Document["startViewTransition"];
  });
  await page.locator(".browse-card").first().click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.locator("html")).toHaveAttribute("data-skipped", "true", { timeout: 5000 });
  await expect(page.locator(".offer-grid article").first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-finished", "true");
  expect(errors).toEqual([]);
});

for (const [lang, theme] of [["en", "light"], ["vi", "dark"]]) {
  test(`product navigation preserves ${lang} and ${theme}`, async ({ page }) => {
    await page.goto(`/catalogue?lang=${lang}&theme=${theme}`);
    await page.evaluate(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((...args: Parameters<Document["startViewTransition"]>) => {
        const transition = start(...args);
        void transition.ready.then(() => {
          const animations = ["group", "old", "new"].map((part) =>
            getComputedStyle(document.documentElement, `::view-transition-${part}(zen-product)`).animationName,
          );
          sessionStorage.setItem("u2-transition", JSON.stringify(animations));
        });
        return transition;
      }) as Document["startViewTransition"];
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
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("u2-transition"))).not.toBe(null);
    expect(JSON.parse((await page.evaluate(() => sessionStorage.getItem("u2-transition")))!)).not.toContain("none");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    if (process.env.ZEN_U2_SHOTS) await page.screenshot({ path: `${process.env.ZEN_U2_SHOTS}/detail-${lang}-${theme}.png` });
  });
}

test("reduced motion and partial or missing transition support retain navigation", async ({ page }) => {
  for (const fallback of ["reduced", "partial", "unsupported"]) {
    await page.emulateMedia({ reducedMotion: fallback === "reduced" ? "reduce" : "no-preference" });
    await page.goto("/catalogue?lang=en&theme=light");
    await page.evaluate((mode) => {
      if (mode === "partial") {
        const supports = CSS.supports.bind(CSS);
        CSS.supports = (property: string, value?: string) => property !== "view-transition-name" &&
          (value === undefined ? supports(property) : supports(property, value));
      }
      document.documentElement.dataset.transitions = "0";
      const start = document.startViewTransition.bind(document);
      Object.defineProperty(document, "startViewTransition", { value: mode === "unsupported" ? undefined :
        (...args: Parameters<Document["startViewTransition"]>) => {
          document.documentElement.dataset.transitions = "1";
          return start(...args);
        } });
    }, fallback);
    const card = page.locator(".browse-card").first();
    await card.click();
    await expect(page).toHaveURL(/\/products\//);
    await expect(page.locator(".offer-grid article").first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-transitions", "0");
  }
});

test("returning to the catalogue clears the previous product name", async ({ page }) => {
  await page.goto("/catalogue?lang=en&theme=light");
  const cards = page.locator(".browse-card");
  await cards.first().click();
  await expect(page).toHaveURL(/\/products\//);
  await page.goBack();
  await expect(cards.first()).toBeVisible();
  await expect.poll(() => page.locator('.browse-card img[style*="view-transition-name"]').count()).toBe(0);
  await cards.nth(1).click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.locator(".offer-grid article").first()).toBeVisible();
});
