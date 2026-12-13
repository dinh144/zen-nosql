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
