# Exam demo security review · 14 December 2026

**Controlled local demo checks passed. Hold public sign-off pending broader coverage and HTTPS verification.**

Tested the Next.js production build on HTTP localhost at port 4417. Repeated the checks after rebasing from `93e9e6c` onto `178efe4`. On that earlier base, TypeScript and the production build passed, Vitest passed 55 tests in 22 files and Playwright passed seven selected tests in 34 seconds. Unit, build and browser runs used the shared heavy lock and nice level 10. No failing P1 or P2 case was observed in this subset. No application code changed.

## Verification after merging `11b8e9f`

The locked production build passed at `ca92b0f`. All 55 unit tests in 22 files passed. All twelve selected Playwright cases passed in 52.4 seconds on localhost with cleanup fixtures and the local planner fixture. Evidence is in `/tmp/zen-build/security-review/{unit3,build3,browser3}`. The earlier bundle and log scan below applies only to the earlier build.

| Action or read | Result on merged build | Scope |
| --- | --- | --- |
| Register, log in, log out | Pass | Normal buyer role and cookie lifecycle, including removal of server session fields |
| Read Studio cart history | Pass | Legacy portrait displayed without rewriting the quote |
| Read and edit cart | Pass | Guest redirect, quantity changes, removal, stale revision conflict |
| Add set, confirm and release | Pass | Local reservation and cancellation with Stripe disabled |
| List orders and read receipt | Pass | Owned orders visible and foreign receipt rendered a 404 page |
| List scenes and read photo | Pass | Owned scene reopened, foreign scene rendered a 404 page and foreign photo returned HTTP 404 |
| Read inventory and save stock | Pass | Owner change preserved held count |
| Read seller orders | Pass | Shop subtotal and private-field omission |
| Read admin report and run inspection | Pass | Role-based navigation and rollback evidence |
| Inline edit | Pass | Sample swap and undo |
| Text plan and preview | Pass | Phone preview, editing and undo in Vietnamese and English |
| Upload, correct, catalogue Q&A, seller report pagination, paid return and webhook | Not run through live HTTP in this selection | No action-level HTTP status claimed |
| Four-account and anonymous replay across every action, live operator injection, role manipulation | Not run | Outside this defensive regression run. No result inferred from ordinary account flows. |

No regression appeared in the executed checks. No application fix or additional failure-specific test was warranted by these results.

## P1 · Executed account and session checks

HTTP status is listed only where the test asserted it. A rendered 404 heading or a final URL does not establish the original response code.

| Case | Result | Observed outcome and source |
| --- | --- | --- |
| Registration and subsequent login | Pass | Both produced a buyer with a server session. The zen cookie had HttpOnly, SameSite=Lax, path / and Secure=false on local HTTP. `e2e/session.spec.ts:5-22`, `lib/auth.ts:31-67`. |
| Logout after each sign-in | Pass | The cookie disappeared and the buyer had neither session nor expiry fields in MongoDB. `e2e/session.spec.ts:15-21`. |
| Cart | Pass | Anonymous navigation ended at home. A signed-in buyer saw their own cart, stable revision on refresh and conflict handling on a stale quote. `e2e/buyer.spec.ts:70-110`, `tests/purchases.test.ts:31-75`. |
| Orders and receipt | Pass | A foreign fixture receipt rendered a 404 heading. Two owned orders appeared. The receipt omitted the fixture payment-session marker. Releasing the reservation restored stock to five available and zero held. `e2e/buyer.spec.ts:112-163`. |
| Scenes and photos | Pass | The foreign scene rendered a 404 heading. The foreign photo returned HTTP 404. Two owned scenes appeared, and reopening the older scene showed its own label. `e2e/buyer.spec.ts:165-203`, `tests/scenes.test.ts:7`. |
| Seller inventory | Pass | The owner saved eight available with two held. The ownership unit case passed. `e2e/seller.spec.ts:83-121`, `tests/seller-stock.test.ts:8`. |
| Seller orders | Pass | The shop subtotal was 520,000 VND. The response omitted foreign, buyer and payment-provider markers. `e2e/seller.spec.ts:123-147`. |
| Admin | Pass | Anonymous and non-admin navigation ended at home. Admin saw seven days, the seller index and the rollback readout. `e2e/admin.spec.ts:13-36`. |
| Complete principal and action matrix | Not run | Existing buyer, seller and admin fixtures clean up their own records. Only the new session test uses the shared email fixture. No new two-buyer, two-seller matrix, direct probes of every action or role-manipulation attempts were run. |

## P2 · Input, provider and privacy coverage

| Case | Result | Evidence and limits |
| --- | --- | --- |
| Query contracts | Pass for unit cases | Category validation rejected non-scalar and operator-shaped values at `tests/catalogue.test.ts:9`. SKU contract checks passed at `tests/product.test.ts:39`. No live injection sweep was performed. |
| Upload validation | Pass for unit cases | Disguised upload and invalid geometry cases passed at `tests/vision.test.ts:3-14`. The decoder limits files to 5 MB and 30 million pixels and re-encodes them at `lib/vision.ts:47-62`. UUID storage and file permissions appear at `app/actions.ts:26-39`. EXIF removal was not measured. Use staged photos because visible content goes to the detector. |
| AI admission | Pass for concurrency | `tests/ai-usage.test.ts:8` checks concurrent reservations. The rolling limit at `lib/ai-usage.ts:4-46` counts operations per buyer. No live model or provider budget check was performed. |
| Payment | Pass for local tests | Signed event retry coverage at `tests/webhook.test.ts:4` and local reservation tests passed. Signature checks are at `app/stripe/webhook/route.ts:4-17` and reconciliation at `lib/stripe.ts:139-151`. No live Stripe delivery or duplicate-event rehearsal was run. |
| Client scripts | Pass for scan | Scanned all 29 JavaScript files under .next/static. Zero matches for local .env key names, values at least eight characters long, MongoDB connection strings, Stripe or Anthropic key patterns, session cookies, bearer tokens or email patterns. |
| Captured browser and server output | Pass for scan | Same scan over the complete second Playwright log including web server output found zero matches. This covers the selected runs only. Unstructured personal details and external log stores were not assessed. |

The fixture session test is in `e2e/session.spec.ts`. Local evidence is in `/tmp/zen-build/security-review/` under unit2, build2 and browser2. The initial quiet run had no server output, so the final run enabled web server diagnostics.

## P3 · Deployment checklist

- Confirm HTTPS sets Secure on the session cookie and the trusted proxy supplies the correct scheme.
- Verify framing policy, nosniff, no-referrer and HSTS at the public origin using `deploy/smoke.sh:16-18`. The CSP in `deploy/Caddyfile:3-9` covers framing only.
- Verify provider budgets, webhook replay handling in test mode, deployed asset and log redaction, and deletion of staged photos.
