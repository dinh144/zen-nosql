# Direction G

Open `/dir-g` for the sample room configurator and `/dir-g/catalogue` for catalogue Q&A. Both default to dark. Add `?theme=light` for the light variant. The same sample slots, set solver, availability checks, signed-in buyer checkout and catalogue contract as direction B power both routes.

The room remains the stage while pins and product cards open the same comparison panel. On desktop the set, proposal and total sit over the photo. On phones the set leads a bottom sheet with a horizontal product rail and a sticky total. The before/after control compares the individual offer using seeded product photography. The sample room photo stays in place.

## Live reference sweep

Reviewed on December 14, 2026. Awwwards dates are nomination dates. Porsche and IKEA dates come from the served build metadata.

| Reference | Date | Observed |
| --- | --- | --- |
| [Porsche 911 Carrera configurator](https://configurator.porsche.com/en-US/mode/model/9921B2) | Dec 13, 2026 | The model stays prominent, small camera views sit in one rail, and the live price sits beside purchase actions. |
| [IKEA Kreativ](https://www.ikea.com/us/en/home-design/) | Dec 9, 2026 | A furnished room gives objects spatial context before individual products take over the interface. |
| [First Chair](https://www.firstchair.app/) · [Awwwards](https://www.awwwards.com/sites/first-chair) | Dec 1, 2026 | Its phone demo offers details, before/after and several room perspectives from one image-led view. |
| [SEASE Point of View](https://ski.sease.it/en/men) · [Awwwards](https://www.awwwards.com/sites/sease-point-of-view) | Dec 2, 2026 | The winter landscape runs to the edge behind compact shopping and account controls. |
| [Tonal](https://tonal.com/) · [Awwwards](https://www.awwwards.com/sites/tonal) | Nov 29, 2026 | Large, short headlines and a localized scrim let the campaign image carry the first screen. |
| [Céragrès](https://www.ceragres.ca/) · [Awwwards](https://www.awwwards.com/sites/ceragres) | Nov 28, 2026 | Material imagery carries the scene, while a restrained interface directs attention to the selection. |
| [OTTO Vase U (III)](https://ottoobjects.com/) · [Awwwards](https://www.awwwards.com/sites/otto-vase-u-iii) | Nov 22, 2026 | A dark canvas and small, persistent commerce controls give reflective object photography room. |
| [Apple iPhone 18 Pro](https://www.apple.com/iphone-18-pro/) · [September product report](https://www.apple.com/environment/pdf/products/iphone/iPhone_18_Pro_and_iPhone_18_Pro_Max_PER_Sept2026.pdf) | Sep 2026 | A small Explore/Buy bar coexists with poster-scale type and image-led product storytelling. |

## Five moves used in G

1. Tonal and Apple inform the type scale. A two-line room title reaches 90px at 1440px, with 11–16px control labels.
2. IKEA and SEASE inform the image treatment. The room bleeds to the viewport edges and the scrim sits behind type and controls.
3. First Chair informs before/after motion. The selected offer images crossfade over 240ms, or swap immediately with reduced motion.
4. Porsche informs density. Selected products share a horizontal rail, details open at their trigger, and the live total stays next to checkout.
5. OTTO and Céragrès inform color. Translucent warm-charcoal panels and a single pale-gold control color let the existing photo and product colors lead. The light variant uses parchment panels.

## Verification

The production build and all 24 unit tests passed. Chromium verified the sample set, proposal totals, selection, comparison, apply/undo, budget, guest checkout, and catalogue citations against B. Axe returned zero WCAG AA violations across 15 audited views and states. The browser checks covered widths from 320px to 1440px. The signed-in payment and live Q&A were outside this browser run.

At 1440 × 900, ImageMagick reported zero changed pixels for both `/` and `/catalogue` against 815dc1e. The compressed body sizes below sum the initial document scripts in fresh browser contexts against the same production build.

| Cold route JS | B | G |
| --- | ---: | ---: |
| Studio | 232,525 B | 253,737 B |
| Catalogue | 194,184 B | 194,191 B |

Nine screenshots and the verification logs are in `/tmp/zen-ui-directions/G/`.
