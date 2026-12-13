# zen on MongoDB

Use Node 26, pnpm and a replica set with mongot. Provide MONGODB_URI in the ignored local environment file with readWrite and dbAdmin limited to goc. Run `pnpm schema` before starting the app. The driver always selects goc. The schema command creates missing collections and uses collMod to update validators without deleting data.

Strict $jsonSchema validators protect direct writes as well as application writes. Users have a unique normalized email for login and a sparse unique digest for one revocable, expiring session per account. Registration always creates buyers. Seller profiles share their user's ID. Catalog products embed bounded variants, category-specific attributes and image paths. Inventory uses the SKU as its primary key so competing reservations contend only on the stock they need. Carts use the buyer ID for a single active set. Orders freeze priced lines to preserve history when a product changes. Scenes keep editable labels together for a single read. Separate aiUsage records preserve billing history independently of edits.

## Reproducible catalog

Run `pnpm seed` after schema setup. A fixed linear congruential sequence generates 5,000 products, 20 sellers, 20,000 accounts and 100,000 historical orders. Powers of uniform draws concentrate purchases on a few products, shops, customers and recent dates. Batches skip existing IDs to protect live writes. Initial inventory is the balance after historical sales. Four categories reuse Studio cutouts and the other six use the scene as a context image. Each category requires its own feature and finish. Numeric prices are whole VND.

For local demos only, supply a private SEED_PASSWORD (10–128 characters) before first seed. This enables u0@zen.example for administration, u1 through u20 for sellers and u21 for buying. Other seed accounts have no login. Password salts are deliberately random.

A unique multikey variants.sku index resolves cart lines to one product. Seller and ID order the catalog. Category and price supply cheaper alternatives. Multikey lines.seller plus descending creation time supports recent sales. Buyer plus descending creation time serves purchase history and the latest private scene in their respective collections.

## Photo privacy and costs

Single-host development uses a private .photos directory. Sharp decodes JPEG, PNG and WebP under 5 MB and 30 megapixels, strips metadata and writes normalized JPEG with a random ID. This avoids chunking small files in GridFS. The route checks ownership against scenes on every read. Back up the directory together with goc. A multi-host deployment would require shared storage.

Claude Haiku 5.5 sees the normalized image after explicit upload. The schema and server parser restrict output to categories, normalized rectangles, attributes and uncertainty. Corrections replace the embedded list atomically. aiUsage records token counts even if parsing fails. Estimated USD uses [standard pricing](https://platform.claude.com/docs/en/about-claude/pricing) on 13 December 2026 of $0.10 per million input tokens and $0.50 per million output tokens for short prompts. A buyer and time index supports the rolling usage check.

## Search and matching

Run `pnpm index` with gcloud ADC for gen-lang-client-0441987938 after seeding. Wait for words and visual to be READY. Vertex gemini-embedding-001 produces 256-dimensional document vectors, one request per distinct bilingual category and attribute combination. Names, serial numbers and prices do not affect visual similarity. The script skips products with stored vectors. Re-embed changed descriptions before serving them.

For each saved label, $search uses category tokens and description text. $vectorSearch retrieves 40 cosine neighbors of a query vector within the same category. $rankFusion combines the two rankings without comparing unrelated score scales. Missing ADC or vector results fall back to labeled text search. The sample uses the twelve original catalog IDs directly. Availability is checked in inventory after retrieval because the search indexes are asynchronous. Append low-price candidates, keep up to six ranked matches plus two alternatives and score by reciprocal rank. The slider uses these candidates in memory. At most 4,096 combinations are enumerated exactly, including duplicate SKU counts. Larger sets start with the strongest choices and repair by score lost per dong saved. Neither path proves global optimality outside its candidates.

## Cart and reservation

Buying a set replaces the active cart with a server-priced quote. A random revision doubles as the order primary key. The transaction consumes that exact cart, checks current prices, moves each quantity from available to held using a conditional update, then inserts the frozen order. A failed match aborts all writes. A repeat returns the buyer's existing order. The driver retries transient write conflicts. The race test exercises the real replica set and checks rollback of a second SKU.

With no Stripe test secret, users can reserve or cancel and see recent orders. Set STRIPE_SECRET_KEY to a test-mode secret and APP_URL to the trusted application origin for hosted card Checkout. Only a server lookup of the returned test session with matching currency, amount and order owner can convert held stock to paid. Cancellation of unpaid local reservations restores stock. Seeded shipped orders illustrate historical fulfillment. Stripe return handling requires the buyer to come back. Webhook reconciliation and automatic expiration of abandoned holds are outside this local demo.
