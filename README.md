# zen

Studio matches desk accessories to a photo and a budget. See [zen on MongoDB](docs/mongodb.md) for database design and [the deployment guide](docs/deploy.md) for hosted setup.

## Quickstart

Use Node 26.15.0 and pnpm 12.26.0. The role grant example below uses `mongosh`. **Use a disposable local replica set** with MongoDB Search, Vector Search and `$rankFusion` support. The repository's deployment pairs MongoDB 9.0.9 with mongot 1.80.0. Use an account with `readWrite` and `dbAdmin` on the selected database and permission to manage Search indexes. `MONGODB_DB` selects the database and defaults to `goc`. A database in the URI can specify authentication context but does not select the app database.

From the repository root, create your local configuration once. Keep existing private files intact.

```bash
pnpm install --frozen-lockfile
cp -n .env.example .env
```

Edit `.env`. Replace `MONGODB_URI` with the actual URI, including any authentication and replica set options your deployment requires. Set `MONGODB_DB` to the empty database you intend to seed (for example, `zen_local_demo`) and ensure the URI account can write to that database. Set three distinct private passwords of 10–128 characters in `SEED_BUYER_PASSWORD`, `SEED_SELLER_PASSWORD` and `SEED_ADMIN_PASSWORD`. Without these, fresh seed accounts cannot sign in. Leave the retired `SEED_PASSWORD` unset. Never commit `.env`.

Check connectivity, apply the schema and regular indexes, then load the sample data.

```bash
node --env-file=.env --input-type=module -e 'import {client,db} from "./lib/db.ts"; try {console.log(db.databaseName, await db.command({ping:1}))} finally {await client.close()}'
pnpm schema
pnpm seed
```

Expect a successful ping, nine validated collections and 5,000 seeded products. For hybrid search, install the Google Cloud CLI and configure Application Default Credentials (ADC) with access to `gemini-embedding-2` in the configured Vertex AI project (`gen-lang-client-0441987938`, location `global`). Skip the login command if ADC is already configured. `pnpm index` creates missing Search indexes and backfills missing 768-dimensional `embedding2` vectors from each product's first image and description. Backfilling can incur Vertex charges. Then check that `words`, `multimodal` and `multimodal_float` are ready and that hybrid search returns results.

```bash
gcloud auth application-default login
pnpm index
node --env-file=.env deploy/check-search.mjs
```

Without Vertex access, skip indexing and try the seeded Studio sample. Legacy 256-dimensional `embedding` vectors do not satisfy the current search prerequisites. Hybrid search requires the new vectors and indexes.

```bash
pnpm dev --port 3000
```

Open [Studio](http://localhost:3000/). Sign in with `u21@zen.example` for the buyer, `u1@zen.example` for seller inventory or `u0@zen.example` for admin reports. Stop the dev server with Ctrl+C before building.

### Optional features

| App flag | Enables with `1` |
| --- | --- |
| `ZEN_INLINE_EDITS` | Inline Studio set adjustments |
| `ZEN_TEXT_EDITS` | Natural-language Studio set edits |
| `ZEN_CATALOGUE_QA` | Buyer catalogue and shopping assistant |

Leave optional keys blank and flags at `0` for the basic sample. Live photo analysis, text edits and assistant replies use `ANTHROPIC_API_KEY`; embedding-backed retrieval uses Vertex ADC. Stripe test payments use a test API key and a signing secret for webhook delivery.

Voyage is optional and does not replace Vertex. Deployment derives `ZEN_AUTOEMBED=1` from a non-empty `VOYAGE_API_KEY` and writes private mongot query and indexing key files. Without the key it sets `ZEN_AUTOEMBED=0`. In a manually configured local stack, enable the flag only after configuring an autoEmbed-capable mongot with both key files; putting the key in `.env` alone does not configure mongot. `pnpm index` then also creates `semantic` on product descriptions (`voyage-4-lite`, 256 dimensions). Search uses this branch only once it is ready; the required-index check does not wait for it.

### Local tests

Install Playwright Chromium, then follow [the isolated database setup](#run-tests-with-isolated-data). If Quickstart populated a custom app database or the replica has no seeded `goc`, use [the direct-seed commands](#seed-the-test-databases-without-goc). The test runners always use `goc_unit` and `goc_e2e`, even when `MONGODB_DB` in `.env` names your app database.

```bash
pnpm exec playwright install chromium
```

Playwright starts the built app on port 4417 and uses 4419 for Stripe cases. `ZEN_E2E_FIXTURE_HAIKU=1` is an isolated Playwright test flag, not an app or deployment feature. It requires a single loopback MongoDB host with working Search indexes, substitutes provider fixtures and blocks external browser requests. No live provider credentials are needed for the fixture run; leave `LIVE_PHOTO` and `STRIPE_FORWARD` off. See [optional live checks](docs/mongodb.md#reproduce-the-checks).

**Windows** — Use WSL2 with the checkout and tools inside Linux for Bash blocks, Unix environment assignments and the exam evidence commands. The latter use GNU `sed -i`, `flock` from util-linux, symbolic links and `/tmp`. In native PowerShell, use `Copy-Item .env.example .env` only if `.env` does not exist. Bash heredocs and these Unix tools require a compatible shell.

## UI stack

zen uses shadcn/ui with the `base-nova` style and Base UI primitives. Tailwind CSS v4 reads the theme in `app/globals.css`. Forms use react-hook-form and `zodResolver` with the shared Zod schemas in `lib/forms/`. Validate submissions again on the server.

| Source | Where it belongs |
| --- | --- |
| `@ai-elements` | Studio request box, suggestions and shimmer in `app/workspace.tsx` |
| `@commercn` | Buyer catalogue, product details, cart and order views from `components/commercn/` |
| `@dashboardblocks` | Admin dashboard blocks in `components/dashboardblocks/` |
| `@tablecn` | Order table and filter components in `components/data-table/` and `components/filter/` |
| `@animate-ui` | Planned icons for Studio pins, seller saves and admin checks via `@animate-ui/react` |

The first four registries are configured in `components.json`. Dashboard and table sources are staged for integration. Animate UI still needs its package installed.

To add a component, run `pnpm exec shadcn add avatar` from the repository root, replacing `avatar` with the component name or a configured `@registry/item`. Review the generated files and dependencies before committing. Import shared controls from `@/components/ui/`, keep existing customizations, and check both themes. See [DESIGN.md](DESIGN.md) for token mappings and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for licensing.

## How to verify

Run these read-only checks from the repository root with Node 26.15.0, dependencies installed via `pnpm install --frozen-lockfile` (pnpm 12.26.0), and `MONGODB_URI` in the ignored `.env` file. These commands inspect the database selected by `MONGODB_DB` (default `goc`). Use an account that can read the collections and list validators, indexes and Search indexes.

```sh
node --env-file=.env scripts/cleanup-test-data.ts
node --env-file=.env deploy/check-search.mjs
node --env-file=.env --input-type=module -e '
import { client, db, products } from "./lib/db.ts"
try {
  for (const { name, options } of await db.listCollections({ type: "collection" }).toArray()) {
    if (name.startsWith("system.")) continue
    const indexes = await db.collection(name).listIndexes().toArray()
    console.log(name, options.validationLevel, options.validationAction,
      options.validator?.$jsonSchema?.required, indexes.map(i => i.name))
  }
  console.log("768-D vectors", await products.countDocuments({ embedding2: { $size: 768 } }))
} finally { await client.close() }'
```

The first command reports totals and non-seed counts. No buyer is eligible without an explicit `--buyer UUID`. Leave off `--apply`. The second checks all three required Search indexes and runs a hybrid query for a mouse using a stored vector. Expect nine application collections with strict validation and 5,000 vectors on a fully indexed seed. For a query plan comparison, run the [seller example](docs/mongodb.md#seller-query-evidence).

### Local quantization measurements (Q1)

[Benchmark data](docs/quantization-bench.json): 50 stored vectors sampled evenly by product ID from 5,000 products. Queries used unfiltered vector search, excluded the source product and used 400 candidates for each ANN search.

| Search | p50 (ms) | p95 (ms) | Recall@10 vs exact | Allocated index bytes |
| --- | ---: | ---: | ---: | ---: |
| Scalar ANN (`multimodal`) | 17.02 | 29.55 | 91% | 19,599,360 |
| Float ANN (`multimodal_float`) | 15.36 | 25.10 | 100% | 15,634,432 |
| Exact float (`multimodal_float`) | 19.43 | 29.90 | Reference | Same index as float ANN |

Recall counts strict top-10 product-ID overlap. Exact ranks 10 and 11 tied on 17 of 50 queries, so equally scored IDs can count as misses. Timings are client-side aggregate-and-fetch measurements from one sequential run with no warm-up, not end-to-end hybrid requests or buyer queries. Allocated bytes are mongot index-directory disk allocation, not RAM.

## Run tests with isolated data

Use a disposable local replica with MongoDB Search and Playwright Chromium. Grant the existing app user access to both test databases. For an example user named `zen` stored in `goc`, run this in `mongosh` as the local administrator. Substitute your user name and its authentication database as needed.

```javascript
db.getSiblingDB("goc").grantRolesToUser("zen", [
  { role: "readWrite", db: "goc_e2e" },
  { role: "dbAdmin", db: "goc_e2e" },
  { role: "readWrite", db: "goc_unit" },
  { role: "dbAdmin", db: "goc_unit" },
])
```

If `goc` on that replica already has the current seed and 768-dimensional `embedding2` data, use the commands below. The snapshot setup needs read access to `goc`. Otherwise use direct seeding below.

```sh
flock /tmp/zen-heavy.lock nice -n 10 pnpm exec tsc --noEmit
flock /tmp/zen-heavy.lock nice -n 10 pnpm test
flock /tmp/zen-heavy.lock nice -n 10 pnpm build
ZEN_E2E_FIXTURE_HAIKU=1 ZEN_CATALOGUE_QA=1 ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 \
  flock /tmp/zen-heavy.lock nice -n 10 pnpm e2e
```

Vitest uses `goc_unit`. Playwright fixtures and both application servers use `goc_e2e`. The setup reads `goc` and uses MongoDB's `$out` to copy BSON documents, including stored vectors. It copies validators and regular indexes, applies this checkout's schema to the test database, and creates and waits for the configured Search indexes before starting Playwright's server. Leave `ZEN_AUTOEMBED` unset for the fixture run. Both runners abort if their isolated database cannot be selected. An unchanged source and intact test snapshot skip the copy. A stale or interrupted snapshot replaces only the corresponding disposable test database. Run at most one invocation of each test runner at a time per replica.

### Seed the test databases without goc

With the same roles on the two test databases, use the database name setting for each setup command. Set distinct demo passwords in `.env` before seeding if you want to run the demo sign-in cases. The first `pnpm index` on a fresh catalogue needs Google ADC for generating embeddings.

```sh
MONGODB_DB=goc_e2e pnpm schema
MONGODB_DB=goc_e2e pnpm seed
MONGODB_DB=goc_e2e pnpm index
MONGODB_DB=goc_unit pnpm schema
MONGODB_DB=goc_unit pnpm seed
ZEN_TEST_USE_SEEDED_DB=1 flock /tmp/zen-heavy.lock nice -n 10 pnpm test
flock /tmp/zen-heavy.lock nice -n 10 pnpm build
ZEN_TEST_USE_SEEDED_DB=1 ZEN_E2E_FIXTURE_HAIKU=1 \
  ZEN_CATALOGUE_QA=1 ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 \
  flock /tmp/zen-heavy.lock nice -n 10 pnpm e2e
```

`MONGODB_DB` selects the database for the app, schema, seed and index commands and defaults to `goc`. Test runners select their own fixed names. With `ZEN_TEST_USE_SEEDED_DB=1`, setup uses the data in those databases directly. A production build can run before MongoDB is configured.
