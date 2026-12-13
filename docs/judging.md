# Studio UI judging

The owner set a target of 10/10 in design, usability, creativity and content, with continued iteration until the cutoff. The builder is GPT-6.2 Sol gservices. Independent judging uses GPT-6.3 Astra gservices in read-only mode.

| Round | Design | Usability | Creativity | Content | Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | 7.4 | 6.1 | 8.0 | 5.8 | `/tmp/zen-judge/round-1/` |
| 2 | 8.1 | 7.6 | 8.3 | 7.7 | `/tmp/zen-judge/round-2/` |
| 3 | 7.5 | 7.0 | 7.5 | 6.5 | `/tmp/zen-judge/round-3/` |
| 4 | 7.8 | 7.6 | 7.3 | 7.2 | `/tmp/zen-judge/round-4/` |
| 5 | 7 | 7 | 6 | 7 | `/tmp/zen-judge/round-5/boards/`, `judge-attached.log` |
| 6 | — | — | — | — | `/tmp/zen-judge/round-6/boards/`, `judge.log`, `judge-retry.log` |
| 7 | — | — | — | — | `/tmp/zen-judge/round-7/` |

The evidence covers Vietnamese home, scene review, matched scene, sign-in, cart, held order, seller, administrator, empty cart and sign-in error at 1440 px light, 1440 px dark and 390 px light. Each screening run also writes its axe results as `axe.json`.

## Round 1

Astra identified overlap from the companion on small screens, a payment configuration message in buyer-facing UI, and a mismatch between the captured budget and checkout totals. It also found cramped English recognition fields, missing links between numbered photo labels and results, bright background content outside mobile modal viewport captures, repetitive seller thumbnails, weak error recovery, and dashboards that took too long to scan on mobile.

The next capture uses the same budget in the matched scene and checkout, a viewport capture for mobile dialogs and the six new catalog illustrations. The app gives the desktop companion its own gutter, uses a visible lower-sheet treatment on smaller screens, labels reservation before checkout, shows the reservation deadline and offers a way back to Studio. Review supports localized descriptions, multiline editing and numbered navigation. Thirty round-one screenshots also had zero automated axe violations.


## Round 2

The second judge used the three attached contact sheets and reported that the shopping flow was clearer. It flagged small controls and metadata, a loss of photographic immersion after upload, unclear substitution language, seller thumbnails on dark surfaces and weak hierarchy across transactional and admin screens. The 30 captured states had zero axe violations. The judge run that read image files through the shell exhausted its context. A fresh run with direct attachments returned the recorded scores. The owner then requested a ready-made asset and requested a ready-made replacement before continuing. An ensuing decision reopened the original character design. The 10/10 target is still open.

## Round 3

The stock Lightbulb build captured 30 states with zero axe violations. The judge flagged small typography, plain recognition fields, less immersive uploaded photos, similar reservation and checkout screens, and mixed thumbnail treatments. The following changes target those defects while retaining the currently committed fallback brand.

## Round 4

All 30 captures passed axe. The independent judge cited image framing, mascot placement, mobile marker association, small secondary type and a tall mobile review. The warm workspace image and clearly labelled 45-minute hold remained strengths.

## Round 5

All 30 captures passed axe. The judge flagged overlapping mascots, crowded markers, inconsistent photo framing, small secondary text, dense dashboards and generated names with numeric suffixes.

## Round 6

The independent judge returned HTTP 429 twice and provided no scores. The three contact sheets are available. The axe log reports zero violations, including repeated desktop-light audits from a partial rerun.

## Round 7

Dialogs place the mark in the heading or within the held-order banner. Uploaded photos retain their original proportions and align at the top of the workspace. Seller and admin headings use Studio typography and the terracotta accent. Seller rows are more compact.

The capture audited 20 screens with zero axe violations. Upload and product matching timeouts prevented a complete capture. The opt-in Playwright live-photo case timed out waiting for review, and direct MongoDB text search returned code 50. The last complete independent scores are round 5's.

## Assistant demo judging

The demo server uses `ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 ZEN_CATALOGUE_QA=1`. Captures cover inline preview and undo, a live Claude budget proposal, and live catalogue citations at 1440 light, 1440 dark with reduced motion, and 390 light. Astra receives timestamp-ordered frames from the WebMs alongside screenshots.

| Round | Design | Usability | Creativity | Content | Evidence |
| --- | --- | --- | --- | --- | --- |
| 8 | 5 | 4 | 7 | 5 | `/tmp/zen-judge/round-8/`, `judge-retry.log` |
| 9 | — | — | — | — | `/tmp/zen-judge/round-9/`, intermediate captures |
| 10 | — | — | — | — | `/tmp/zen-judge/round-10/`, `judge.log` |
| 11 | 6 | 5 | 8 | 5 | `/tmp/zen-judge/round-11/`, `judge.log` |
| 12 | 7 | 6 | 8 | 6 | `/tmp/zen-judge/round-12/`, `judge.log` |
| 13 | 7 | 6 | 8 | 7 | `/tmp/zen-judge/round-13/`, `judge-retry.md` |
| 14 | 7 | 7 | 8 | 6 | `/tmp/zen-judge/round-14/`, `judge-retry-2.md` |

Astra flagged overlapping cards, a detached Angle Lamp, and indistinguishable evidence links. The next iteration separates card controls from offers, shows both versions of changed items and totals, and anchors the Angle Lamp to the recommendation. Catalogue citations include images, sellers, SKUs, price and stock. Round 10 hit HTTP 429. It does not count toward the stop rule of all four scores at least 9 or two consecutive scored rounds without improvement.

Round 11 recorded zero axe violations across 15 captured states. Astra asked for a clear reference-photo label, accurate treatment of an unchanged total, and a tighter workspace with prices and product IDs prominent in catalogue evidence.

Round 12 had zero axe violations. Astra asked for visible feedback when changing the budget yields the same set, an explanation of unchanged AI selections, a slimmer mobile purchase bar, larger product previews, and clearer recommendation and pin states.

Rounds 13 and 14 each audited 15 states with zero axe violations. Round 14 gained a usability point. The follow-up removes the reserved desktop gutter and keeps the reference image visible while the product panel scrolls.
