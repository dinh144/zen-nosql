# Exam demo security review · 14 December 2026

**Hold public sign-off. Use a controlled demo with synthetic accounts, photos and test payments.**

The scope is commit `93e9e6c`. This is a static inventory of controls and outstanding verification. The priorities below rank preflight work. They do not represent confirmed vulnerabilities. Each check describes an expected defensive outcome. No live requests, database writes, builds, bundle inspections or tests were performed.

## P1 · Before sharing the demo publicly

- **Confirm session protection at the deployed HTTPS origin.** `lib/auth.ts:9-17,31-76` checks a token digest and expiry, assigns new registrations the buyer role, rotates the session on login and clears it on logout. The seven-day login cookie uses HttpOnly, SameSite=Lax and a Secure flag derived from forwarded HTTPS. On the actual demo origin, confirm all three flags and verify logout invalidates the session. The short-lived checkout preference cookie at `app/actions.ts:114-117` is separate from authentication.
- **Verify account isolation with disposable fixtures.** Use a buyer pair and two shops with distinct labelled records. Check each account's rendered data and returned records against its own fixture list. Confirm unrelated inventory and order snapshots remain unchanged. Verify seller and buyer sessions receive no admin evidence. The action and handler inventory below gives the relevant checks.
- **Verify release artifacts and log redaction.** Source inspection found no NEXT_PUBLIC references in app or lib. Server code uses provider credentials at `lib/assistant/qa.ts:56`. Review the actual client output and retained logs with synthetic canaries before using real credentials. Confirm that tokens, payment data, photos and provider request bodies are absent. The generic reconciliation message at `lib/expire-holds.ts:22` is one example of limited logging, not evidence about framework logs.

## P2 · Before enabling paid services or real photos

- **Upload privacy.** `next.config.ts:1` caps server actions at 6 MB. `lib/vision.ts:47-62` limits files to 5,000,000 bytes and 30 million pixels, checks JPEG, PNG or WebP against decoded format, and re-encodes a resized image. `app/actions.ts:18-39` uses a generated UUID, exclusive creation and private file modes. Check that a synthetic tagged image loses GPS and EXIF metadata. Visible personal details remain part of the pixels sent for detection at `lib/vision.ts:64-100`. Use staged images and agree on deletion after the demo.
- **Payment reconciliation.** `app/stripe/webhook/route.ts:4-17` checks a five-minute timestamp window and an HMAC with constant-time comparison. `lib/stripe.ts:139-151` reconciles checkout state against Stripe. `lib/checkout.ts:53-83,89-115` handles reservation and settlement in transactions. In test mode, confirm repeated delivery leaves one transition and one stock adjustment. Verify an invalid signature leaves the fixture unchanged. `tests/webhook.test.ts:4` covers a retry when lookup is disabled.
- **Model data and spend.** `lib/ai-usage.ts:4-46` reserves rolling tickets per buyer and operation, twelve per hour each. This is an operation count, not a currency budget. Confirm provider spending limits independently. With the local model fixture, verify rejected admissions cause no provider calls and unsupported selections yield no private or invented evidence. `lib/assistant/qa.ts:10-48,62-85` selects catalogue evidence by index. `app/set-actions.ts:97-134,250-263` scopes scene reads, checks admission and parses proposed commands. Keep account records and secrets out of model inputs.

## P3 · Deployment hardening and repeatable checks

- **Headers.** `deploy/Caddyfile:3-9` specifies frame-ancestors 'none', nosniff, no-referrer and one day of HSTS. The CSP covers framing only. Confirm the deployed values using the checks in `deploy/smoke.sh:16-18`. Evaluate a broader script policy in report-only mode before enforcing it.
- **Query contracts.** `lib/model.ts:23-25` validates scalar SKUs using a fixed Unicode pattern excluding slashes. `app/seller/inventory/page.tsx:13-19` checks page and SKU types and bounds. `app/cart/page.tsx:24-36` validates quantity and delegates checkout. Keep regression coverage for non-scalar values, operator-shaped objects, path separators and literal punctuation in supported SKUs. Expect rejection or literal equality according to the field contract, with no unintended writes.

## Authorization inventory

| Surface | Source and expected authority |
| --- | --- |
| Sign-in and logout | `app/actions.ts:4-9`, `app/navigation.tsx:54` and `lib/auth.ts:9-76` use the current session for logout. |
| Upload, correct and read photos | `app/actions.ts:18-69` scopes scenes to the buyer. `app/photos/[id]/route.ts:9-21` validates ID shape and checks scene ownership before reading. `app/scenes/page.tsx:12-16` lists buyer scenes. |
| Inline and text editing, preview check | `app/set-actions.ts:65-81,97-109,266-277` distinguishes the public sample from owned scenes. Text edits and preview checks require a buyer. |
| Cart, history, reserve and release | `app/actions.ts:88-125` derives the buyer from the session. `app/cart/page.tsx:13-36` rechecks the owner for edits and delegates confirmation. |
| Orders, receipt and payment return | `app/orders/page.tsx:11-15`, `app/orders/[id]/page.tsx:17-38`, `lib/purchases.ts:30-36` and `app/paid/route.ts:6-22` pass the session buyer to reads and payment verification. Receipt actions delegate to confirm and release. |
| Shop inventory, reports and orders | `app/seller/shop.tsx:8-13`, `app/seller/inventory/actions.ts:7-12` and `app/actions.ts:128-132` derive the seller ID server-side. `lib/reports.ts:148-163` filters order lines by seller. |
| Admin | `app/admin/page.tsx:12` and `app/admin/actions.ts:7` separately require admin access. |
| Catalogue assistant | `app/api/assistant/qa/route.ts:5-36` checks buyer access and limits the request body to 4,096 bytes. |
| Stripe webhook | `app/stripe/webhook/route.ts:4-17` uses provider authentication independent of browser sessions. |

The release decision should be revisited after deployment checks and fixture results are recorded. Source inspection alone cannot establish the behavior of the deployed proxy, client assets or provider configuration.
