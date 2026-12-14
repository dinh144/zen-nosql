# zen on MongoDB

Use Node 26, pnpm and a replica set with mongot. Provide MONGODB_URI in the ignored local environment file with readWrite and dbAdmin limited to goc. Run `pnpm schema` before starting the app. The driver always selects goc. The schema command creates missing collections and uses collMod to update validators without deleting data.

Strict $jsonSchema validators protect direct writes as well as application writes. Users have a unique normalized email for login and a sparse unique digest for one revocable, expiring session per account. Registration always creates buyers. Seller profiles share their user's ID. Catalog products embed bounded variants, category-specific attributes and image paths. Inventory uses the SKU as its primary key so competing reservations contend only on the stock they need. Carts use the buyer ID for a single active set. Orders freeze priced lines to preserve history when a product changes. Scenes keep editable labels together for a single read. Separate aiUsage records preserve billing history independently of edits.

## Reproducible catalog

Run `pnpm seed` after schema setup. A fixed linear congruential sequence generates 5,000 products, 20 sellers, 20,000 accounts and 100,000 historical orders. Powers of uniform draws concentrate purchases on a few products, shops, customers and recent dates. Batches skip existing IDs to protect live writes. Initial inventory is the balance after historical sales. Four categories use the original Studio cutouts. Mouse, chair, desk, shelf, plant and mat use their own category images. Reseeding updates only seeded products that still have the original scene placeholder, preserving other image edits and historical order snapshots. Each category requires its own feature and finish. Numeric prices are whole VND.

For local demos, replace the old shared `SEED_PASSWORD` in the ignored environment file with three distinct private values of 10–128 characters. Set `SEED_BUYER_PASSWORD` for u21, `SEED_SELLER_PASSWORD` for u1 through u20 and `SEED_ADMIN_PASSWORD` for u0, all at the zen.example domain. Run `pnpm seed` to migrate existing accounts. A changed password rotates the salted hashes and clears sessions for that role. Reusing the same values preserves active sessions. Omitting all three leaves existing accounts alone and creates new accounts without login access.

A unique multikey variants.sku index resolves cart lines to one product. Seller and ID order the catalog. Category and price supply cheaper alternatives. Multikey lines.seller plus descending creation time supports recent sales. Buyer plus descending creation time serves purchase history and the latest private scene in their respective collections.

## Photo privacy and costs

Run `pnpm schema` before enabling the correction quota on an existing database. Each buyer gets 12 label saves per rolling hour independently of uploads. Each save can request up to eight embeddings. The server reuses up to 256 recent scene and description embeddings per process, including concurrent requests. Every save still checks current catalogue and stock data.

Single-host development uses a private .photos directory. Sharp decodes JPEG, PNG and WebP under 5 MB and 30 megapixels, strips metadata and writes normalized JPEG with a random ID. This avoids chunking small files in GridFS. The route checks ownership against scenes on every read. Back up the directory together with goc. A multi-host deployment would require shared storage.

Claude Haiku 5.5 sees the normalized image after explicit upload. The schema and server parser restrict output to categories, normalized rectangles, attributes and uncertainty. Corrections replace the embedded list atomically. aiUsage records token counts even if parsing fails. Estimated USD uses [standard pricing](https://platform.claude.com/docs/en/about-claude/pricing) on 13 December 2026 of $0.10 per million input tokens and $0.50 per million output tokens for short prompts. A buyer and time index supports the rolling usage check.

## Search and matching

Run `pnpm index` with gcloud ADC for gen-lang-client-0441987938 after seeding. Wait for words and visual to be READY. Vertex gemini-embedding-001 produces 256-dimensional document vectors, one request per distinct bilingual category and attribute combination. Names, serial numbers and prices do not affect visual similarity. The script skips products with stored vectors. Re-embed changed descriptions before serving them.

For each saved label, $search uses category tokens and description text. $vectorSearch retrieves 40 cosine neighbors of a query vector within the same category. $rankFusion combines the two rankings without comparing unrelated score scales. Missing ADC or vector results fall back to labeled text search. The sample uses the twelve original catalog IDs directly. Availability is checked in inventory after retrieval because the search indexes are asynchronous. Append low-price candidates, keep up to six ranked matches plus two alternatives and score by reciprocal rank. The slider uses these candidates in memory. At most 4,096 combinations are enumerated exactly, including duplicate SKU counts. Larger sets start with the strongest choices and repair by score lost per dong saved. Neither path proves global optimality outside its candidates.

## Cart and reservation

Buying a set replaces the active cart with a server-priced quote. A random revision doubles as the order primary key. The transaction consumes that exact cart, checks current prices, moves each quantity from available to held using a conditional update, then inserts the frozen order. A failed match aborts all writes. A repeat returns the buyer's existing order. The driver retries transient write conflicts. The race test exercises the real replica set and checks rollback of a second SKU.

With no Stripe test secret, users can reserve or cancel and see recent orders. Set STRIPE_SECRET_KEY to a test-mode secret and APP_URL to the trusted application origin for hosted card Checkout. Only a server lookup of the returned test session with matching currency, amount and order owner can convert held stock to paid. Cancellation of unpaid local reservations restores stock. Seeded shipped orders illustrate historical fulfillment. Reservations expire after 45 minutes. Run `pnpm schema` before deploying the expiry worker so the orders validator accepts the expired state and provider bookkeeping. A long-lived Next.js Node process sweeps on startup and once a minute. The partial `held_by_age` index keeps the scan on active holds. A MongoDB TTL index would delete the order without returning quantities or preserving history. The sweeper instead uses the same conditional transaction as manual cancellation to mark the order expired and restore every SKU exactly once. It handles legacy holds using their creation time. This process timer requires an always-on Node process. A scale-to-zero host needs a scheduled invocation of the same `expireHolds` function.

Stripe sessions expire at the same deadline. Stripe requires 30 minutes remaining when a new Checkout session is created. A session already created can be reopened until the hold expires. The app records an attempt before calling Stripe and saves its session ID on success. If it loses that response or sees an older order, the sweep looks up sessions by creation time and matches the order reference. It settles verified card payments, expires any still-open sessions before releasing stock, and retries when reconciliation fails. Keep the same test account credentials available until all of its holds are reconciled. No charges are taken when Stripe is disabled. Configure `STRIPE_WEBHOOK_SECRET` for `POST /stripe/webhook` and forward `checkout.session.completed` and `checkout.session.expired`. The handler verifies the raw body's signature and age, and fetches the authoritative test Checkout Session before invoking the same MongoDB settlement used by the buyer return. It responds with HTTP 503 when webhook configuration or reconciliation is unavailable, so Stripe can retry. Replays are idempotent. Run `pnpm e2e e2e/stripe.spec.ts` with the Stripe test key to check hosted card approval, decline and signed webhook delivery.

## Seller and administrator

The server reads the authenticated role from MongoDB. A seller query filters by the signed-in ID and removes other sellers' lines and buyer identities before serialization. The admin pipeline matches paid and shipped orders over seven Vietnam calendar days. A single $facet produces daily order counts before unwinding, plus top SKUs by units and sellers by gross VND after unwinding. A separate $group on aiUsage by day and model sums estimated Claude costs without multiplying them by order lines. Date-first indexes support these reporting windows.

### Seller query evidence

Measured 13 December 2026 on the local replica set. The natural scan simulates the unindexed plan without removing a working index. Both plans returned the same number of rows. Timings reflect a single local run.

```js
const query = { "lines.seller": "U20", created: { $lt: new Date("2026-12-13T00:00:00Z") } }
for (const hint of [{ $natural: 1 }, { "lines.seller": 1, created: -1 }]) {
  const result = await orders.find(query).sort({ created: -1 }).limit(20)
    .hint(hint).explain("executionStats")
  const { nReturned, totalDocsExamined, totalKeysExamined, executionTimeMillis } = result.executionStats
  console.log(nReturned, totalDocsExamined, totalKeysExamined, executionTimeMillis)
}
```

| Plan | Returned | Documents examined | Index entries | ms |
| --- | ---: | ---: | ---: | ---: |
| Before, natural scan | 20 | 100001 | 0 | 38 |
| After, seller then descending date | 20 | 20 | 20 | 0 |

The compound multikey index narrows the scan to the seller, supplies the sort and lets MongoDB stop at the twentieth result.

### Replica-set rehearsal

The MongoDB 9.0.9 rehearsal restored the seeded catalog to the `zenRehearsal` replica set on loopback port 27117. Its primary reported 5,000 products with 5,000 stored embeddings. The nine Vitest checks passed against the restored database, including two-buyer last-unit contention, full rollback, repeat checkout and idempotent release on expiry. The 9.0.4 binary and original data directory remain available for rollback.

### Search service rehearsal

mongot 1.80.0 ran on loopback port 27128 with the existing dedicated SCRAM service user and a separate index data directory. Both `words` and `visual` reported `READY` and queryable. Live application retrieval for “graphite claw grip” reported hybrid ranking and returned eight offers. The production-start Playwright photo case parsed the desk photo, displayed the hybrid result and reserved and released a set. The original mongot package remains beside 1.80.0 in the local toolchain.

### Judged fusion comparison

Run on the restored MongoDB 9.0.9 and mongot 1.80.0 catalog. Each query fixes the category and uses the app's Vertex query embedding. The lexical and vector branches each return up to 40 products, with 400 vector candidates. Rank fusion uses equal branch weights. Score fusion uses `minMaxScaler` and `avg`. After each pipeline returns, the same inventory snapshot filters out products without an available SKU. A hit requires both judged attributes in the table. The table shows the first hit's rank before cheap backfill and budget optimization.

| Category and query | Judged finish / feature | Lexical | Vector | `$rankFusion` | `$scoreFusion` |
| --- | --- | ---: | ---: | ---: | ---: |
| Mouse, chuột cầm lòng bàn tay màu kem | ivory / palm | 1 | 1 | 1 | 1 |
| Mouse, graphite claw grip | graphite / claw | 1 | 1 | 1 | 1 |
| Chair, ghế lưới màu bạc | silver / mesh | 1 | 1 | 1 | 1 |
| Chair, high back orange | orange / high | 1 | 1 | 1 | 1 |
| Desk, bàn gỗ sồi sâu 70 cm | oak / 70 cm | 1 | 1 | 1 | 1 |
| Desk, 80 cm moss green | moss / 80 cm | 1 | 1 | 1 | 1 |
| Shelf, kệ bạc 2 tầng | silver / 2 tiers | 1 | 1 | 1 | 1 |
| Shelf, orange three tiers | orange / 3 tiers | 1 | 1 | 1 | 1 |
| Plant, dương xỉ chậu màu kem | ivory / fern | 1 | 1 | 1 | 1 |
| Plant, pothos in a graphite pot | graphite / pothos | 1 | 1 | 1 | 1 |
| Mat, thảm nỉ gỗ sồi | oak / felt | 1 | 1 | 1 | 1 |
| Mat, neon blue rubber | blue / rubber | miss | miss | miss | miss |
| Hits in top 3 | out of 12 | 11 | 11 | 11 | 11 |
| Mean reciprocal rank | miss counts as 0 | 0.917 | 0.917 | 0.917 | 0.917 |
| Median aggregation time | local ms, one pass | 14 | 13 | 28.5 | 36 |

For “neon blue rubber,” lexical ranked oak felt P49 first. Vector ranked orange linen P119 first, while rank fusion chose orange linen P1319 and score fusion chose orange linen P1019. The seeded mat descriptions contain category terms, so lexical can retrieve mats on the category terms alone. The category-filtered vector branch can also return a nearest neighbor when the requested material is absent. Fusion combines the retrieved candidates, so the top product can change even when all methods miss the requested attributes. The eleven positive queries were judged on repeated seeded attribute combinations, and this sample showed no relevance gain from switching fusion methods. Timings exclude embedding and inventory retrieval, and the comparison did not measure multi-slot budget feasibility.

### Constraint validation rehearsal

On MongoDB 9.0.9, a disposable collection started with a legacy row whose integer quantity was −1. Applying a strict validator requiring a nonnegative integer preserved the row. A `collMod` with `validationLevel: "constraint"` rejected promotion with code 12370902 and identified that row. After repairing its quantity to 1, a separate `collMod` set `prepareConstraintValidationLevel: true`, then the promotion succeeded. An invalid write failed with code 121. The same write with `bypassDocumentValidation: true` failed with code 2. The rehearsal dropped the disposable collection after checking that it still contained only the repaired row.

## Reproduce the checks

On the seeded database run `pnpm test`, `pnpm build` and `pnpm e2e`. Set LIVE_PHOTO=1 for the live Playwright case, which sends the original prototype photo to Claude and uses Vertex ADC for retrieval. It writes screenshots to test-results and cancels its hold. Browser tests remove their generated accounts, orders, carts, scenes and AI usage and reverse their own stock changes. Vitest cleans up its temporary documents. Run write tests on a disposable replica set when possible because a killed worker can bypass teardown.

For historical browser fixtures, stop test traffic and preview with `node --env-file=.env scripts/cleanup-test-data.ts`. Review the matched counts before adding `--apply` to delete in a transaction. Only UUID buyer accounts with UUID addresses at example.test and their linked records qualify. Accounts with open holds, unknown payments or shipped orders are excluded. The script keeps seeded IDs, unlinked records, photo files and all inventory, including historical stock changes.

[Live photo and matches](demo/core.png) · [Phone layout](demo/phone.png) · [Reserved order](demo/reserved.png)

For a live local webhook check, start Stripe CLI forwarding both Checkout events to `http://127.0.0.1:4419/stripe/webhook`, set its signing secret in the ignored environment file, and run `STRIPE_FORWARD=1 pnpm e2e e2e/stripe.spec.ts`. The acceptance test holds the browser return until the forwarded event has already marked the order paid. The return then verifies the same order without deducting stock again. The ordinary test run uses signed fixture deliveries against real Stripe test sessions.
