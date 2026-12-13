# zen · Three ways to shop a desk

Run `pnpm dev` and open a route below. Select **Quản lý** for the seller view, **EN** for English or the moon for dark mode. The prototypes open on the same example after photo recognition. The image, four labels, twelve offers and seller figures are fixtures. **Mua cả bộ** opens a review of the current set. Uploads, live AI, inventory, accounts, checkout and payment are outside this comparison.

| Direction | Desktop 1440 × 900 | Phone 390 × 844 | Seller 1440 × 900 | Slider · 3 s |
| --- | --- | --- | --- | --- |
| [A · Folio](http://localhost:3000/proto/a) | [Light](a-hero-1440x900-light.png) · [Dark](a-hero-1440x900-dark.png) | [Light](a-hero-390x844-light.png) | [Light](a-admin-1440x900-light.png) | [WebP](a-slider-1152x720-light.webp) |
| [B · Studio](http://localhost:3000/proto/b) | [Light](b-hero-1440x900-light.png) · [Dark](b-hero-1440x900-dark.png) | [Light](b-hero-390x844-light.png) | [Light](b-admin-1440x900-light.png) | [WebP](b-slider-1152x720-light.webp) |
| [C · Pinboard](http://localhost:3000/proto/c) | [Light](c-hero-1440x900-light.png) · [Dark](c-hero-1440x900-dark.png) | [Light](c-hero-390x844-light.png) | [Light](c-admin-1440x900-light.png) | [WebP](c-slider-1152x720-light.webp) |

**Try the same move in each.** Start with the orange lamp pinned. Move the budget from 4,000,000 ₫ to 2,000,000 ₫. The shelf, headphones and keyboard change, taking the total from 3,720,000 ₫ to 1,910,000 ₫. Click a label or product pin to keep a second item. Press Home on the focused slider to see the shortfall and disabled purchase button. The matcher reserves pinned prices and each remaining minimum, then upgrades by tier in fixture order. This favors earlier slots when cash runs low. It cannot guarantee the closest visual match.

## A · Folio · `/proto/a`

![Folio](a-hero-1440x900-light.png)

A furniture magazine spread puts the photograph and slider together. A ruled list keeps each finish, pin and price in place while replacements fade upward over 320 ms. Lora headings and olive ink carry through to a seller ledger with a shaded order line. [Daydream](https://www.daydream.ing/) informed the serif shopping prompt, [Dupe](https://dupe.com/) the controls over an interior photograph, and [mymind](https://mymind.com/) the quiet spacing around the headline. **Trade-off** Small thumbnails make close visual comparisons harder, especially on a phone. The slider and final total sit far apart on wide screens.

## B · Studio · `/proto/b`

![Studio](b-hero-1440x900-light.png)

A full-width work surface gives the photograph one side and a two-by-two catalog the other. Cobalt marks locks and prices. New offers slide sideways over 200 ms. Plus Jakarta Sans and the compact view switch continue into the seller report with separate columns for volume and product rankings. [Linear](https://linear.app/) informed the view switch and dense controls, [Stripe](https://stripe.com/) the color hierarchy and alignment of figures, and [Dupe](https://dupe.com/) the prominent room scene. **Trade-off** The tighter crop leaves little margin around the lamp. Product finishes have to be inferred from images and names.

## C · Pinboard · `/proto/c`

![Pinboard](c-hero-1440x900-light.png)

A central print sits among four taped swatches. Each replacement springs into its own spot, keeping the price and pin close to the cutout. Nunito, purple ink and paper colors carry into the seller chart and product ranking. [Fine Acts on Awwwards](https://www.awwwards.com/sites/fine-acts), Site of the Day on 13 December 2026, informed the object-first poster composition in its winning preview. [mymind](https://mymind.com/) inspired the colored categories and [Daydream](https://www.daydream.ing/) the centered heading. **Trade-off** Tilt and distributed prices slow comparison. The phone moves the four swatches into a grid below the image. A larger catalog would need a different layout.

## Shared release checks

Versions were checked against the npm registry on 13 December 2026. Dates below are package publication dates in UTC. All directions use the same controls and motion library. Motion respects the system reduced-motion preference. All three local OFL fonts include the Vietnamese subset. See [image and type credits](../credits.md).

| Use | Package | Published |
| --- | --- | --- |
| A headings | [Lora v37 · Fontsource Variable 5.3.1](https://registry.npmjs.org/@fontsource-variable/lora) | 2026-12-06 |
| A controls and B | [Plus Jakarta Sans v12 · Fontsource Variable 5.3.1](https://registry.npmjs.org/@fontsource-variable/plus-jakarta-sans) | 2026-12-06 |
| C | [Nunito v32 · Fontsource Variable 5.3.1](https://registry.npmjs.org/@fontsource-variable/nunito) | 2026-12-06 |
| Budget control | [Base UI React 1.9.0](https://registry.npmjs.org/@base-ui/react) | 2026-10-09 |
| Offer changes | [Motion 15.0.2](https://registry.npmjs.org/motion) | 2026-12-08 |
| Icons | [Lucide React 1.91.0](https://registry.npmjs.org/lucide-react) | 2026-12-12 |
| App Router | [Next.js 16.5.1](https://registry.npmjs.org/next) | 2026-12-07 |
| Views | [React](https://registry.npmjs.org/react) and [React DOM](https://registry.npmjs.org/react-dom) 19.3.1 | 2026-10-14 |
| Type checking | [TypeScript 7.0.2](https://registry.npmjs.org/typescript) | 2026-07-08 |

## Verification

The production build generated all three routes. No lint script is configured. Playwright 1.65.2 with headless Chromium 158 captured all twelve PNGs and three slider moves. The screenshot review caught an overcropped photograph and a cut-off purchase row in B. After revisions, all twelve pages fit their capture dimensions and axe reported zero violations. The local desktop Lighthouse run scored 100 for performance and 100 for accessibility on each initial hero. These are single runs with local assets and fixture data. Visual review was by the builder alone. The owner selected B · Studio. The live app uses the lowercase zen wordmark. No independent jury score has been recorded.
