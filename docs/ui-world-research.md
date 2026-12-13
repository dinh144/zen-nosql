# UI systems for zen

Research snapshot 13 December 2026 UTC. The working baseline is Next 16.5.1, React 19.3.1, Base UI 1.9.0, Motion 15.0.2 and plain CSS. zen already has working purchase and reservation flows, Vietnamese and English UI, and an assistant with explicit confirmation and undo. Adoption cost below is qualitative and assumes those flows remain intact. See the [existing stack](../package.json), [Studio design](../DESIGN.md), and [parallel commerce, Asian UI, assistant and reference survey](ui-world-research-commerce.md).

Versions and publish dates below are npm registry values, and weekly downloads are rounded npm last-week counts from the same snapshot. GitHub stars and last pushes are snapshot values where available. Downloads are package requests, not active users or React 19 compatibility evidence. The GitHub API returned a rate limit for parts of the sweep. Public READMEs remained available for many projects. “Unverified” marks gaps instead of treating a missing release as evidence of inactivity.

## Meta and recent platform work

| Project | Verified release or activity | What zen could use | Adoption cost |
| --- | --- | --- | --- |
| [Astryx](https://github.com/meta/astryx) · [Core package](https://www.npmjs.com/package/@astryxdesign/core) · [Next quick start](https://github.com/meta/astryx/tree/main/packages/core#quick-start) | MIT, 36.2k stars, pushed 13 Dec. Core, neutral theme and CLI **0.7.23**, 11 Dec, core **853k/week**. Canary **0.7.24-canary.gea6661b**. The official repository is **meta/astryx**, with the former facebook URL redirecting there. | React 19+ themed components and templates, theme tokens as CSS overrides, packaged styles, CLI docs and source ejection with `swizzle`. Core is explicitly described as beta despite its npm latest tag. The June launch date has not been verified. | **Medium**. Prototype in a scoped route with neutral theme and package CSS. No StyleX compiler is required for prebuilt components, though StyleX is a peer. Check whether reset and portal theming can stay isolated. |
| [StyleX](https://github.com/meta/stylex) · [npm](https://www.npmjs.com/package/@stylexjs/stylex) | MIT, **0.19.2** on 12 Nov, **3.10m/week**, 10.6k stars, pushed 13 Dec. | Type-safe static atomic styling for new systems. Astryx’s packaged styles can be consumed with plain CSS overrides. | **High** if adopted as a project-authoring standard. Avoid taking on its compiler merely to try Astryx. |
| [React Strict DOM](https://github.com/react/react-strict-dom) · [npm](https://www.npmjs.com/package/react-strict-dom) | MIT, **0.0.55** on 9 Jan, **454k/week**, 3.6k stars, pushed 16 Nov. | Common React primitives for web and native. Relevant only if zen starts to share source with native React. | **High**. The current Android shell renders the web app, so cross-platform primitives solve no immediate Studio UI problem. |

The [Astryx README](https://github.com/meta/astryx#overview) documents 150+ components, local fonts, light and dark modes and the theme system. The [core documentation](https://github.com/meta/astryx/tree/main/packages/core) distinguishes native component imports from CLI-generated layouts. Before evaluating its MCP in a coding environment, verify its official entry point and permissions. No Astryx MCP tool was exposed in this session.

## Registries and motion

| Project | Verified release or activity | What fits | Cost for zen |
| --- | --- | --- | --- |
| [shadcn/ui](https://ui.shadcn.com/docs/registry) · [repo](https://github.com/shadcn-ui/ui) · [npm](https://www.npmjs.com/package/shadcn) | MIT, CLI **4.24.1** on 4 Dec, **19.0m/week**, 130.5k stars, pushed 10 Dec. Registry items have independent revisions. | Own the source of a comparison dialog, empty state or assistant composer. The registry schema makes dependencies explicit. | **Low** for anatomy translated to current CSS, **medium** for copied Tailwind recipes. Keep one dialog primitive per flow. |
| [Magic UI](https://github.com/magicuidesign/magicui) | MIT, 24.2k stars, pushed 11 Dec. Registry, no package release used. | Give the Angle Lamp a bounded reveal when a comparison or citation arrives. | **Low** for one idea rendered with existing Motion. Do not put continuous effects behind pricing text. |
| [Aceternity UI](https://ui.aceternity.com/) | Official component index verified as entry point. Repo, revision and item licensing unverified. | Compare the leading image and explanatory callout composition. | **Low** for an independently styled pattern. Verify license before copying individual components or assets. |
| [Origin UI](https://github.com/origin-space/originui) | README verified. Release and stars unverified. | Dense accessible inputs, segmented choices and field anatomy. | **Low** for CSS translation, **medium** for direct registry import. |
| [21st.dev](https://github.com/serafimcloud/21st) | README verified. Item dates and licensing vary. | Search within a broad community registry when a specific missing interaction is identified. | **Medium**. Review provenance, item dependencies and license individually. |
| [React Bits](https://github.com/DavidHDev/react-bits) | 54.2k stars, pushed 6 Dec. GitHub returns NOASSERTION for the license. | Motion reference for a controlled assistant state change. | **Low** to study, **unverified** to copy before reading the license. |
| [Motion Primitives](https://github.com/ibelick/motion-primitives) | MIT, 7.2k stars, pushed 28 Sep. No npm runtime release used. | Shared-layout highlight from selected offer to preview, with focus kept in place. | **Low**. zen already carries Motion. |
| [Animate UI](https://github.com/animate-ui/animate-ui) | README verified. Release and stars unverified. | Dialog and tabs that enter at the same origin as the initiating control. | **Low** for a CSS/Motion adaptation. |
| [Cult UI](https://github.com/nolly-studio/cult-ui) · [Kokonut UI](https://github.com/kokonut-labs/kokonutui) | READMEs verified. Per-item revisions and licenses unverified. | Study conversational composer and input group density. | **Medium** for direct adoption because the source and styling assumptions vary per item. |
| [Skiper UI](https://skiper-ui.com/) · [Eldora UI](https://www.eldoraui.site/) · [Hover.dev](https://www.hover.dev/) · [Indie UI](https://indie-ui.com/) | Reference entries. Current release, repository activity and terms unverified in this snapshot. | Treat as motion and composition references for the lab. | **Low** for studying. No copy-in decision until primary metadata and item terms can be checked. |
| [Motion](https://motion.dev/docs/react) · [npm](https://www.npmjs.com/package/motion) | MIT, **15.0.2** on 8 Dec, **43.9m/week**. | Existing reduced-motion support, layout and presence transitions. | **Low**. Use the installed package and test transitions with keyboard and reduced motion. |

## Full systems

| System | npm release, date and license | Fit | Adoption cost |
| --- | --- | --- | --- |
| [Base UI](https://base-ui.com/) · [npm](https://www.npmjs.com/package/@base-ui/react) | **1.9.0**, 9 Oct, MIT, **35.1m/week** | Existing primitives for slider and dialogs, with full control over appearance. | **Low**. Retain and fill gaps with composition. |
| [Radix Themes](https://github.com/radix-ui/themes) · [npm](https://www.npmjs.com/package/@radix-ui/themes) | **3.3.0**, 31 Jan, MIT, **1.83m/week** | Ready-made dense controls, badges and data cards. | **Medium**. Theme boundary plus package CSS, duplicate primitives if used across all screens. |
| [HeroUI](https://www.heroui.com/) · [npm](https://www.npmjs.com/package/@heroui/react) | **3.2.9**, 8 Dec, Apache-2.0, **1.15m/week** | Styled components and accessible composition. | **Medium–high**. Check the v3 styling pipeline and app-wide tokens before broad adoption. |
| [Mantine](https://mantine.dev/) · [npm](https://www.npmjs.com/package/@mantine/core) | **9.9.1**, 10 Dec, MIT, **4.41m/week** | Provider and stylesheet, practical seller tools and forms. | **Medium** in an isolated dashboard; **high** for whole-site replacement. |
| [Chakra UI](https://chakra-ui.com/) · [npm](https://www.npmjs.com/package/@chakra-ui/react) | **3.38.0**, 3 Nov, MIT, **2.54m/week** | Accessible recipes and semantic tokens for a larger admin project. | **High** for zen because it introduces a separate styling system. |
| [Park UI](https://github.com/cschroeter/park-ui) · [Ark UI](https://ark-ui.com/) · [npm](https://www.npmjs.com/package/@ark-ui/react) | Park release unverified. Ark **5.40.3**, 10 Dec, MIT, **1.64m/week**. | Ark’s headless state machines are useful for a complex new widget. Park adds styling recipes. | **Medium** for an individual primitive, **high** for replacing Base UI. |
| [React Aria Components](https://react-spectrum.adobe.com/react-aria/) · [npm](https://www.npmjs.com/package/react-aria-components) | **1.23.0**, 2 Dec, Apache-2.0, **9.03m/week** | Strong candidate for a product comparison grid, keyboard focus and localized currency inputs. | **Medium** for one widget. Plain CSS can stay. |
| [Untitled UI React](https://www.untitledui.com/react) · [Tremor](https://github.com/tremorlabs/tremor-npm) | Untitled current release and terms unverified. Tremor **3.18.7**, 13 Jan 2025, Apache 2.0, **511k/week**. | Reference toolbar and dashboard metric hierarchy. | **Medium–high** for direct copy-in because of styling and licensing boundaries. |
| [Once UI](https://github.com/once-ui-system/nextjs-starter) · [npm](https://www.npmjs.com/package/@once-ui-system/core) | **3.5.0**, 9 Dec, MIT, **21k/week** | Cohesive visual tokens and editorial compositional reference. | **Medium** as a library, lower for a self-contained experiment. |
| [Tailwind Plus](https://tailwindcss.com/plus) | Commercial product. Catalogue rather than an npm release. | Catalyst and commerce reference patterns for forms, summaries and fulfilment interfaces. | **High** for direct adoption with plain CSS and separate commercial terms. |

## Six-month scan

The [daily](https://github.com/trending/typescript?since=daily), [weekly](https://github.com/trending/typescript?since=weekly) and [monthly](https://github.com/trending/typescript?since=monthly) TypeScript charts and [daily](https://github.com/trending/css?since=daily), [weekly](https://github.com/trending/css?since=weekly), [monthly](https://github.com/trending/css?since=monthly) CSS charts were opened. Notable near-term leads were [OpenUI](https://github.com/thesysdev/openui) on TypeScript weekly, [Stitch skills](https://github.com/google-labs-code/stitch-skills) on TypeScript monthly, [Oat](https://github.com/knadh/oat) on CSS weekly and [IBM Plex](https://github.com/IBM/plex) on CSS monthly. OpenUI is MIT and offers a generative UI protocol. zen's constrained assistant already produces typed intents independently of the rendering layer, so use it to compare model-to-view contracts before adding any dependency. Oat is relevant as a compact CSS-first reference. Trending is a dated discovery sample and cannot rank the past six months.

| Publisher | Dated primary evidence | Implication |
| --- | --- | --- |
| Google | [Material Web](https://github.com/material-components/material-web), [npm](https://www.npmjs.com/package/@material/web) **2.5.0**, 15 Jul, Apache-2.0, **144k/week**. [Material 3 Expressive](https://m3.material.io/). | Treat expressive motion and shape as reference. The Material Web package release alone does not verify that it implements the latest expressive guidance. |
| Microsoft | [Fluent UI](https://github.com/microsoft/fluentui), [npm](https://www.npmjs.com/package/@fluentui/react-components) **9.75.3**, 24 Nov, MIT, **744k/week**. | Dense enterprise interaction examples for seller and admin. |
| GitHub | [Primer React](https://github.com/primer/react), [npm](https://www.npmjs.com/package/@primer/react) **38.49.0**, 10 Dec, MIT, **67k/week**. | Data density and narrow-screen action hierarchy. |
| IBM | [Carbon](https://github.com/carbon-design-system/carbon), [npm](https://www.npmjs.com/package/@carbon/react) **1.122.1**, 3 Dec, Apache-2.0, **217k/week**. | Readable comparison tables and predictable dashboard states. |
| Atlassian | [Design System](https://atlassian.design/), [npm button](https://www.npmjs.com/package/@atlaskit/button) **25.8.6**, 2 Dec, Apache-2.0, **292k/week**. | Check package-specific terms and follow their content hierarchy for operational screens. |
| Apple | [Liquid Glass design guidance](https://developer.apple.com/design/human-interface-guidelines/materials). No Apple-supported React kit verified. | A translucent overlay may work over a still image. Keep pricing and purchasing on an opaque surface. |
| Vercel and primitives | [v0 changelog](https://v0.app/changelog), [shadcn changelog](https://ui.shadcn.com/docs/changelog), [Base UI changelog](https://base-ui.com/react/overview/changelog), [Radix releases](https://github.com/radix-ui/primitives/releases). [Radix Dialog npm](https://www.npmjs.com/package/@radix-ui/react-dialog) **1.3.4**, 7 Dec, MIT, **104.6m/week**. | Registry output is a starting point. Confirm dependencies and keyboard behavior in zen before committing generated source. |

## Ten patterns to bring into the lab

1. Keep the reference photograph visible beside the set on desktop. Label it as evidence and annotate changed items where shoppers will see the old reference. [Astryx layout guidance](https://github.com/meta/astryx/tree/main/packages/core#page-layouts)
2. Provide a keyboard-operable budget slider and a plain statement of unspent budget or why a move changed no offers. [Base UI Slider](https://base-ui.com/react/components/slider)
3. Give replacements a before/after view with equal-size thumbnails and aligned prices. Put factual deltas before decoration. [Carbon data table](https://carbondesignsystem.com/components/data-table/usage/)
4. Keep Apply, Dismiss and Undo independent. Use a restrained entrance for the proposal, preserving keyboard focus and announcing errors. [Motion accessibility](https://motion.dev/docs/react-accessibility)
5. Lead catalogue citations with product, seller, SKU, price and availability. Offer optional details for lengthier specs. [Primer DataTable](https://primer.style/product/components/data-table/)
6. Give cart and checkout one dominant action and keep item and total summaries aligned. [Shopify cart context](https://shopify.dev/docs/api/hydrogen/latest/components/cart/cartform)
7. For seller results, show filters and active state above the table and keep per-row actions adjacent to their record. [Fluent DataGrid](https://react.fluentui.dev/?path=/docs/components-datagrid--docs)
8. For admin states, put a metric's period and comparison directly on the card and provide an accessible tabular alternative. [Carbon Charts accessibility](https://charts.carbondesignsystem.com/accessibility)
9. On mobile put the concise reserve action and total together with enough bottom spacing that the bar cannot cover the last item. [Vant ActionBar](https://vant-ui.github.io/vant/#/en-US/action-bar)
10. Make Angle Lamp a local status companion. Give each semantic outcome an ordinary text label so the animation can disappear without taking the explanation with it. [React Aria accessibility](https://react-spectrum.adobe.com/react-aria/accessibility.html)

## Provisional shortlist

1. **Base UI plus existing CSS and Motion** is the production control. It reuses existing slider and dialogs and preserves the most code. Its cost is primarily design work.
2. **Astryx** is the best scoped alternate to test. It fits the version target, has a CSS-first consumption path and enough layout components to compare workflows. Its beta API and reset/portal boundaries need a real Next 16 probe.
3. **React Aria Components** for a behavior-heavy comparison surface. It can coexist with plain CSS, but duplicating existing primitives across the whole application offers little.
4. **Mantine** for a seller/admin-focused prototype. Styling and provider adoption cost is moderate in a route and larger across Studio.
5. **Radix Themes** as a compact styled benchmark. It is quick to demo and needs renewed visual and accessibility checks under zen’s typography and palette.

## Next 16 compatibility probe

Five packages installed together in an isolated app under `/tmp/zen-ui-probe` with Next 16.5.1, React 19.3.1 and pnpm 12.26.0. The optimized production build passed. Each route rendered “Phối góc làm việc”, a product card with “Đèn bàn Ánh Nắng” and a VND figure. Chromium verified that the slider changed on Arrow Right, the dark mode switched, and the comparison dialog opened. The last column measures cold production route JavaScript transfer, including shared Next and React script bytes. It excludes CSS and fonts and is not a package-only bundle comparison. The raw results are in `/tmp/zen-ui-probe/results.json` and each dialog has a corresponding PNG.

| Implementation | Color scheme | Axe beyond the scratch page title | Cold JS |
| --- | --- | --- | ---: |
| Base UI | CSS tokens + browser color scheme | None across light, dark and modal | 163 KiB |
| Astryx | Neutral theme provider in light and dark | None across light, dark and modal | 298 KiB |
| React Aria Components | CSS tokens + browser color scheme | None across light, dark and modal | 165 KiB |
| Mantine | Provider-driven light and dark | Light contrast and unnamed close control in modal | 176 KiB |
| Radix Themes | Theme appearance light and dark | Slider accessible name and dark contrast | 171 KiB |

The harness lacked document titles and axe reported this on the pages. The Mantine and Radix findings describe the small probe configuration rather than the libraries as a whole. Vietnamese text rendered in Chromium with this harness, but the run did not measure individual font-glyph coverage or screen-reader announcements. Peer compatibility was verified by a production build and browser interactions for these five packages only. Published issue history is incomplete because the GitHub API rate-limited the sweep.

## Prototype directions

| Direction | Route and captures | Trade-off |
| --- | --- | --- |
| A, Astryx | `/dir-a`, `/tmp/zen-ui-directions/A/` | Packaged theme and slider give a structured workbench. The probe transferred 135 KiB more JS than Base UI on a cold route. |
| B, commerce | Separate implementation and captures in `/tmp/zen-ui-directions/B/`. See the [commerce survey](ui-world-research-commerce.md). | Commerce-first navigation makes pricing and product decisions prominent. |
| C, editorial | `/dir-c`, `/tmp/zen-ui-directions/C/` | Existing Base UI with a larger scene, serif headings and compact offer rows. More bespoke visual styling, with no new UI runtime dependency for this direction. |

A and C use the same fixed prototype fixtures to isolate layout differences. Each route has Studio, applied edit and catalogue captures at 1440 light, 1440 dark and 390 light. All 18 captures passed the selected axe AA rules and the horizontal overflow check. These two routes demonstrate selection, pinning, preview/apply/undo, budget display and catalogue filtering. They do not use the live assistant or checkout.
