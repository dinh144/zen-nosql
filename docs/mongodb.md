# zen on MongoDB

Use Node 26.15.0, pnpm 12.26.0 and a MongoDB replica set with mongot. Set `MONGODB_URI` in the ignored `.env` file. The driver selects `MONGODB_DB` when set and defaults to `goc`. The database name in the URI does not select the application database. For setup, grant `readWrite` and `dbAdmin` on `goc`. Run `pnpm schema` before starting the app. It creates missing collections and indexes and uses `collMod` to update existing validators. It leaves existing documents and extra indexes in place. For read-only inspection, see [How to verify](../README.md#how-to-verify).

All nine application collections use `$jsonSchema` with `strict` validation and `error` on invalid writes. The app trims and lowercases email addresses before login or registration. MongoDB enforces unique email values and a sparse unique index on the session digest. Each account has at most one revocable session that expires after seven days. Registration always creates buyers. Seller profiles share their user's ID. Catalog products embed bounded variants, category-specific attributes and image paths. Inventory uses the SKU as its primary key so competing reservations contend only on the stock they need. Carts use the buyer ID for a single active set. Orders freeze priced lines to preserve history when a product changes. Scenes keep editable labels together for a single read. Separate aiUsage records preserve billing history independently of edits.

## Reproducible catalog

Run `pnpm seed` after schema setup. A fresh seed produces 5,000 products, 5,990 inventory records, 20 sellers, 20,000 accounts and 100,000 historical orders. A fixed pseudorandom sequence skews purchases toward a few products, shops, customers and recent dates. Initial inventory is generated separately from historical sales. Each category requires a finish and a category-specific feature. Prices are whole VND.

Reseeding fills missing IDs, preserves existing stock and orders, and updates recognized legacy image paths. Use the separate text migration below for existing product names and descriptions. The ten categories share 60 Codex-generated portraits by finish and feature. The [portrait migration](../lib/portraits.ts) checks the seed ID, SKU, category, attributes and previous image before replacing a cutout or category image. Order lines retain their original snapshots. The app can display a newer thumbnail when reading them.

On 14 December 2026, the local `rs0` replica (MongoDB 9.0.4) had 256-dimensional embeddings for all 5,000 seeded products. Of those products, 1,994 referenced 24 portrait files and 3,006 still used legacy images. All 60 mapped files were present in the repository.

For local demos, replace the old shared `SEED_PASSWORD` in the ignored environment file with three distinct private values of 10–128 characters. Set `SEED_BUYER_PASSWORD` for u21, `SEED_SELLER_PASSWORD` for u1 through u20 and `SEED_ADMIN_PASSWORD` for u0, all at the zen.example domain. Run `pnpm seed` to migrate existing accounts. Changing a password rotates the salted hashes and clears sessions for the affected demo accounts only. Reusing the same values preserves active sessions. Omitting all three leaves existing accounts alone and creates new accounts without login access.

A unique multikey variants.sku index resolves cart lines to one product. Seller and ID order the catalog. Category and price supply cheaper alternatives. Multikey lines.seller plus descending creation time supports recent sales. Buyer plus descending creation time serves purchase history and the latest private scene in their respective collections.

## Data and retention

There is no account deletion flow. Logout clears the session. Manually deleting a user removes that profile, credentials and session only. Carts, orders, scenes, AI records, shop and catalogue data do not cascade. The app keeps a private normalized JPEG per saved scene, discards the original and unlinks the JPEG if scene insertion fails. No automatic expiry applies. Recovery extends only to the last paired backup of MongoDB and `.photos`. The app schedules no backups.

Four AI HTTP calls in `lib/` share usage tracking. Three call Claude for photo detection, set planning and catalogue answers. One Vertex client serves four sites in search (corrections and edits), catalogue answers, admin comparison and indexing. The seed-name migration also uses it. Each request records an attempt, including failures. Cache hits make no call. Missing token counts are flagged and contribute no estimate. Earlier untracked calls, process crashes and failed writes can leave gaps. Reconcile actual charges with provider invoices.

## Photo privacy and costs

Run `pnpm schema` before enabling quotas on an existing database. Each buyer can make 12 attempts per rolling hour for each operation. Photo uploads, label corrections, set edits and catalogue questions have separate limits. An atomic update to one `aiUsage` document per buyer and operation admits requests by `_id`. Quota documents use the Unix epoch as their creation date to keep them out of recent cost reports.

Run `pnpm schema` before deploying Studio interpretation reuse. The `studioIntents` collection stores validated, nonempty commands for seven days. Its SHA-256 key covers the normalized prompt, buyer, UI language, model, `CATALOGUE_REVISION` (default `1`), slot context including finish palettes and pins, and budget context. Bump the revision when publishing a changed catalogue. The raw prompt is absent from cache records. The application checks `expiresAt` on every read because MongoDB removes expired rows asynchronously. Prices, stock and search results are fetched again. A hit creates a zero-cost `aiUsage` entry with `cacheHit: true`. Admin reports it separately from provider calls. New embeddings remain billable.

A correction can request up to eight embeddings. The server caches up to 256 scene and description pairs per process and shares pending requests. Matching reads current products and stock even when it reuses a vector.

Single-host development uses a private .photos directory. Sharp decodes JPEG, PNG and WebP up to 5,000,000 bytes and 30 megapixels, strips metadata and writes normalized JPEG with a random ID. This avoids chunking small files in GridFS. The route checks ownership against scenes on every read. Back up the directory together with goc. A multi-host deployment would require shared storage.

Claude Haiku 5.5 sees the normalized image after explicit upload. The schema and server parser restrict output to categories, normalized rectangles, attributes and uncertainty. Corrections replace the embedded list atomically. aiUsage records token counts even if parsing fails. [Usage tracking](../lib/ai-usage.ts) estimates costs at $0.10 per million Haiku input tokens, $0.50 per million output tokens and $0.15 per million recorded Gemini embedding input tokens. These are application estimates. The schema creates `{ buyer: 1, operation: 1, created: -1 }` and `{ created: -1 }` on `aiUsage`. The local replica also retains an older `{ buyer: 1, created: -1 }` index.

## Search and matching

Run `pnpm index` after seeding with Google Application Default Credentials for Vertex AI in `gen-lang-client-0441987938`. Wait for `words` and `visual` to be queryable and `READY`. The script creates missing Search indexes by name and skips products that already have embeddings. Vertex `gemini-embedding-001` produces one 256-dimensional document vector per distinct input text. The input is the product description, which the seed builds from bilingual category labels, model, shop, finish and feature. Photos, SKUs and prices are excluded.

For an existing catalogue, preview the seed text migration with `node --env-file=.env scripts/migrate-seed-names.ts`. It reports counts, examples and a conservative Vertex estimate. After a backup and review, adding `--apply` embeds each distinct changed description once, then updates only the guarded product names, descriptions and vectors in one transaction. An estimate above $0.05 stops the migration before any Vertex call. The migration skips custom text and mismatched seed facts.

For each label, `$search` filters on the category token and searches the description. The `visual` index uses cosine similarity on `embedding` with a category filter. `$vectorSearch` considers 400 candidates and returns up to 40 neighbors. `$rankFusion` combines the two top-40 lists by rank and returns up to 40 products. If no query vector is available or fusion fails or returns no rows, retrieval falls back to keyword search. If that search fails, the app reports an unavailable search. The default sample reads products P0–P11 directly.

Matching adds low-price candidates, checks inventory and keeps up to eight offers per slot. It favors distinct appearances and, for a requested finish, includes matching alternatives. The slider solves in memory. It checks every combination when there are at most 4,096, accounting for repeated SKUs. For larger sets it fills the most constrained slots first and reduces cost by the least score lost per dong saved. Neither path proves global optimality outside its candidates.

## Cart and reservation

Buying a set replaces the active cart with a server-priced quote. A random revision doubles as the order primary key. The transaction consumes that exact cart, checks current prices, moves each quantity from available to held using a conditional update, then inserts the frozen order. A failed match aborts all writes. A repeat returns the buyer's existing order. The driver retries transient write conflicts. The admin last-unit check inserts one temporary inventory record and starts two independent transactions using checkout’s conditional `holdUnits` write. It reports commits, stock conflicts and the final counters, then removes the record. It creates no product, cart or order. The background sweep removes abandoned timestamped race records older than an hour, excluding listed SKUs. The race test exercises the real replica set and checks that losing the last unit of the second SKU rolls back the first SKU too.

With no Stripe test secret, users can reserve or cancel and see recent orders. Set STRIPE_SECRET_KEY to a test-mode secret and APP_URL to the trusted application origin for hosted card Checkout. The server verifies the test session, VND amount and order reference before settling payment. The browser return also checks the signed-in buyer. Cancellation of unpaid local reservations restores stock. Seeded shipped orders illustrate historical fulfillment. Reservations become eligible for expiry after 45 minutes. Run `pnpm schema` before deploying the expiry worker so the orders validator accepts the expired state and provider bookkeeping. A long-lived Next.js Node process polls on startup and once a minute. It uses no change stream. The partial `held_by_age_and_id` index orders active holds by creation time and order ID. A MongoDB TTL index would delete the order without returning quantities or preserving history. The sweeper instead uses the same conditional transaction as manual cancellation to mark the order expired and restore every SKU exactly once. It handles legacy holds using their creation time. This process timer requires an always-on Node process. A scale-to-zero host needs a scheduled invocation of the same `expireHolds` function.

Stripe sessions expire at the same deadline. The app requires at least 31 minutes remaining to create a session, allowing a margin over Stripe’s 30-minute minimum. An existing open session can be reopened until the hold expires. The app records an attempt before calling Stripe and saves its session ID on success. If it loses that response or sees an older order, the sweep looks up sessions from the order creation second through its fixed expiry second, inclusive, and matches the order reference. Run `pnpm schema` before deployment to allow the optional `stripeRecoveryAfter` cursor and add the partial `held_by_age_and_id` index. Each sweep visits at most 50 due holds and makes at most 12 provider calls, including expiry requests. Each order gets at most four calls. Completed pages of up to 100 sessions are checkpointed on the held order. An incomplete or ambiguous lookup keeps stock held. A process restart resets the due-order rotation but retains completed provider pages. A missing Stripe configuration keeps legacy or attempted Stripe checkouts on hold. Only a known local reservation can expire without Stripe. The sweeper settles verified card payments, expires any still-open sessions before releasing stock, and retries when reconciliation fails. Keep the same test account credentials available until all of its holds are reconciled. No charges are taken when Stripe is disabled. Configure `STRIPE_WEBHOOK_SECRET` for `POST /stripe/webhook` and forward `checkout.session.completed` and `checkout.session.expired`. The handler verifies the raw body's signature and age, and fetches the authoritative test Checkout Session before invoking the same MongoDB settlement used by the buyer return. It responds with HTTP 503 when webhook configuration or reconciliation is unavailable, so Stripe can retry. Replays are idempotent. Run `pnpm e2e e2e/stripe.spec.ts` with the Stripe test key to check hosted card approval, decline and signed webhook delivery.

Studio proposal details explain the retained candidates after locks. The solver searches exactly up to 4,096 combinations, then uses greedy selection and budget repair for larger sets. Direct swaps are sequential. A budget overage is the cost of replacing one item while keeping the rest of the proposal fixed. Up to three sold-out SKUs per retrieval are shown. Exact size checks require an unambiguous named item and measurement, such as `monitor shelf, width 60 cm` or `desk, depth 80 cm`. A conflicting pin or keep instruction prompts the buyer to revise the request. Dimensions are never inferred from photos.

Questions that explicitly refer to these results use the current category’s server-derived grid of at most twelve displayed SKUs. The selector can cite up to three matching entries. Other questions retain category-wide retrieval.

## Seller and administrator

The server reads the authenticated role from MongoDB. A seller query filters by the signed-in ID and removes other sellers' lines and buyer identities before serialization. The admin pipeline matches paid, shipped and held orders created across seven Vietnam calendar days. The default week ends on the most recent paid or shipped order date, falling back to today without sales. Today selects the seven days ending today. Later payments and cancellations update the original creation week using current state. External refunds leave gross sales unchanged because no refund ledger is stored.

Run `pnpm schema` before deploying the Stripe and usage changes. Verified Checkout sessions store `stripeTest` from Stripe’s `livemode`. The optional exclusion removes confirmed tests from paid counts, gross sales and rankings. Holds remain visible. Legacy orders with unknown mode stay included, so the filtered amount can still include seed data. Choose a different end date in the dashboard or use `/admin?end=2026-12-13`. Sales and AI costs share that interval. Today's window stops at the report time. The daily branch of `$facet` counts orders before unwinding and separates reserved amounts from paid and shipped sales. The other branches exclude holds, unwind the lines and rank the top five SKUs by units and shops by gross VND. A separate `$group` on `aiUsage` sums estimated costs by day, model and operation. Date-first indexes support both reporting windows.

In MongoDB evidence, **Run check** reuses G4’s document vector to check index execution and tests a stock rollback. **Compare live** asks Vertex for a fresh query embedding and shows the top three keyword and `$rankFusion` results side by side. The hybrid column includes both input ranks. A dash means no rank was reported for that input. If embedding or fusion fails the panel marks that column unavailable. A single comparison cannot establish overall relevance.

### Seller query evidence

Measured on 14 December 2026 on the local `rs0` replica. The natural scan simulates the unindexed plan without removing an index. Totals and timings vary with test traffic. Run from the repository root with the [verification prerequisites](../README.md#how-to-verify).

```sh
node --env-file=.env --input-type=module -e '
import { client, orders } from "./lib/db.ts"
try {
  const query = { "lines.seller": "U20", created: { $lt: new Date("2026-12-13T00:00:00Z") } }
  for (const hint of [{ $natural: 1 }, { "lines.seller": 1, created: -1 }]) {
    const result = await orders.find(query).sort({ created: -1 }).limit(20)
      .hint(hint).explain("executionStats")
    const { nReturned, totalDocsExamined, totalKeysExamined, executionTimeMillis } = result.executionStats
    console.log(nReturned, totalDocsExamined, totalKeysExamined, executionTimeMillis)
  }
} finally { await client.close() }'
```

| Plan | Returned | Documents examined | Index entries | ms |
| --- | ---: | ---: | ---: | ---: |
| Natural scan | 20 | 100254 | 0 | 42 |
| Seller then descending date | 20 | 20 | 20 | 0 |

The compound multikey index narrows the scan to the seller, supplies the sort and lets MongoDB stop at the twentieth result.

### Replica-set rehearsal

A separate MongoDB 9.0.9 rehearsal restored the seeded catalog to the `zenRehearsal` replica set on loopback port 27117. Its primary reported 5,000 products with 5,000 stored embeddings. The nine Vitest checks in that rehearsal passed against the restored database, including two-buyer last-unit contention, full rollback, repeat checkout and idempotent release on expiry. The 9.0.4 binary and original data directory remain available for rollback.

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

Follow the [isolated test setup](../README.md#run-tests-with-isolated-data). Vitest writes to `goc_unit`, and Playwright writes to `goc_e2e`. Both use `goc` as a read-only seed source. The catalogue test creates a temporary view of seed products to isolate browsing from concurrent fixtures. The browser buyer fixture uses a unique address, reverses its held or paid stock changes and removes its database records in a transaction. It then removes its photo files. Interrupted tests can leave data behind.

For the live photo case, set `LIVE_PHOTO=1`, leave `ZEN_E2E_FIXTURE_HAIKU` off and supply `ANTHROPIC_API_KEY`, Vertex credentials and working Search indexes. The test sends `public/desk.webp` to Claude after normalization, writes screenshots to `test-results` and cancels its hold.

For a read-only snapshot of historical paid test candidates, run `node --env-file=.env scripts/preview-paid-test-orders.ts`. It accepts no arguments. It includes paid orders with a Stripe test session or a generated fixture buyer. The preview compares current available plus held stock with the deterministic inventory seed and the aggregate paid test quantity per SKU. It cannot prove individual restoration, account for manual edits, or reconstruct deleted orders. Never credit stock based on these hints alone.

For historical browser fixtures, stop test traffic. Use only buyer IDs verified against the test-run record. Preview with `node --env-file=.env scripts/cleanup-test-data.ts --buyer UUID` and repeat `--buyer UUID` for additional buyers. Without IDs the script reports counts only and refuses `--apply`. The script also verifies each selected UUIDv4 buyer has a UUIDv4 email local part at `example.test`. Paid or shipped orders are reported for manual reconciliation and protect the entire account. Any order outside the allowed cancelled or expired UUIDv4 orders with no session or a test session also protects its buyer. Review the results before repeating the exact list with `--apply`. The transaction deletes only eligible accounts, carts, qualifying orders, UUIDv4 scenes and matching usage or quota records. It never adjusts inventory or deletes photos.

[Live photo and matches](demo/core.png) · [Phone layout](demo/phone.png) · [Reserved order](demo/reserved.png)

For a live local webhook check, start Stripe CLI forwarding both Checkout events to `http://127.0.0.1:4419/stripe/webhook`, set its signing secret in the ignored environment file, and run `STRIPE_FORWARD=1 pnpm e2e e2e/stripe.spec.ts`. The acceptance test holds the browser return until the forwarded event has already marked the order paid. The return then verifies the same order without deducting stock again. The ordinary test run uses signed fixture deliveries against real Stripe test sessions.
