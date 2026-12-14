# zen

Studio matches desk accessories to a photo and a budget. See [zen on MongoDB](docs/mongodb.md) for setup, search, reservations and test isolation.

## Quickstart

Use Node 26.15.0, pnpm 12.26.0 and `mongosh`. Start a dedicated [Atlas Local deployment](https://www.mongodb.com/docs/atlas/cli/current/atlas-cli-deploy-local/) or a MongoDB replica set with MongoDB Search and Vector Search. Transactions need a replica set. The search pipeline needs `$rankFusion` (MongoDB 8.0 or newer). Get the deployment URI and an account with `readWrite` and `dbAdmin` on the selected database and permission to manage Search indexes. **Use a disposable local deployment.** `MONGODB_DB` selects the database and defaults to `goc`. A database in the URI can specify authentication context but does not select the app database.

From the repository root, create your local configuration once. Keep existing private files intact.

```bash
pnpm install --frozen-lockfile
cp -n .env.example .env
```

Edit `.env`. Replace `MONGODB_URI` with the actual URI, including any authentication and replica set options your deployment requires. Set three distinct private passwords of 10–128 characters in `SEED_BUYER_PASSWORD`, `SEED_SELLER_PASSWORD` and `SEED_ADMIN_PASSWORD`. Without these, fresh seed accounts cannot sign in. Leave the retired `SEED_PASSWORD` unset. Never commit `.env`.

Check connectivity, apply the validators and indexes, then load the sample data.

```bash
node --env-file=.env --input-type=module -e 'import {client,db} from "./lib/db.ts"; try {console.log(db.databaseName, await db.command({ping:1}))} finally {await client.close()}'
pnpm schema
pnpm seed
```

Expect a successful ping, eight validated collections and 5,000 seeded products. To enable hybrid search, install the Google Cloud CLI and obtain Vertex AI access to the [configured project](docs/mongodb.md#search-and-matching). Indexing can incur charges. With that access, run the following and repeat the last check until both indexes are ready.

```bash
gcloud auth application-default login
pnpm index
node --env-file=.env deploy/check-search.mjs
```

Without Vertex access, skip indexing and try the seeded Studio sample. Hybrid search and the full [exam evidence](docs/exam-evidence.md) require the search prerequisites. Photo analysis uses `ANTHROPIC_API_KEY`. Leave optional keys blank and flags at zero for the basic sample.

```bash
pnpm dev --port 3000
```

Open [Studio](http://localhost:3000/). Sign in with `u21@zen.example` for the buyer, `u1@zen.example` for seller inventory or `u0@zen.example` for admin reports. Stop the dev server with Ctrl+C before building.

### Local tests

Follow [the isolated database setup](#run-tests-with-isolated-data) to grant local access and choose between copying a seeded `goc` and seeding the test databases directly. Vitest selects `goc_unit`. Playwright selects `goc_e2e` for both the fixtures and the app servers. Use a disposable local replica set for these tests.

```bash
pnpm exec playwright install chromium
pnpm test
pnpm build
pnpm e2e
```

Playwright starts the production server on port 4417 and uses 4419 for Stripe test mode. The admin comparison needs working Search indexes and live Vertex access. See [test prerequisites and optional live checks](docs/mongodb.md#reproduce-the-checks).

**Windows** — Use WSL2 with the checkout and tools inside Linux for Bash blocks, Unix environment assignments and the exam evidence commands. The latter use GNU `sed -i`, `flock` from util-linux, symbolic links and `/tmp`. In native PowerShell, use `Copy-Item .env.example .env` only if `.env` does not exist. Bash heredocs and these Unix tools require a compatible shell.

## How to verify

Run these read-only checks from the repository root with Node 26.15.0, dependencies installed via `pnpm install --frozen-lockfile` (pnpm 12.26.0), and `MONGODB_URI` in the ignored `.env` file. The driver defaults to `goc`. Use an account that can read the collections and list validators, indexes and Search indexes.

```sh
MONGODB_DB=goc node --env-file=.env scripts/cleanup-test-data.ts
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
  console.log("256-D vectors", await products.countDocuments({ embedding: { $size: 256 } }))
} finally { await client.close() }'
```

The first command reports totals and non-seed counts. No buyer is eligible without an explicit `--buyer UUID`. Leave off `--apply`. The second checks both Search indexes and runs a keyword query for a mouse. Expect eight application collections with strict validation and 5,000 vectors on a fully indexed seed. For a query plan comparison, run the [seller example](docs/mongodb.md#seller-query-evidence).

## Run tests with isolated data

Use a local seeded `goc` replica with MongoDB Search, stored embeddings, and Playwright Chromium. Grant the existing app user access to the two disposable databases. In `mongosh`, as the local administrator, run the following against the database that owns the app user. Replace `zen` if your app uses a different username.

```javascript
db.getSiblingDB("goc").grantRolesToUser("zen", [
  { role: "readWrite", db: "goc_e2e" },
  { role: "dbAdmin", db: "goc_e2e" },
  { role: "readWrite", db: "goc_unit" },
  { role: "dbAdmin", db: "goc_unit" },
])
```

```sh
nice -n 10 pnpm test
flock /tmp/zen-heavy.lock nice -n 10 pnpm build
ZEN_CATALOGUE_QA=1 ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 \
  flock /tmp/zen-heavy.lock nice -n 10 pnpm e2e
```

Vitest uses `goc_unit`. Playwright fixtures and both application servers use `goc_e2e`. The setup reads `goc` and uses MongoDB's `$out` to copy BSON documents, including stored embeddings. It copies validators and regular indexes, applies this checkout's schema to the test database, and waits for both Search indexes before starting Playwright's server. Both runners abort if their isolated database cannot be selected. An unchanged source and intact test snapshot skip the copy. A stale or interrupted snapshot replaces only the corresponding disposable test database. Run at most one invocation of each test runner at a time per replica. Live AI and Stripe tests require their usual credentials.

### Seed the test databases without goc

With the same roles on the two test databases, use the database name setting for each setup command. Set distinct demo passwords in `.env` before seeding if you want to run the demo sign-in cases. The first `pnpm index` on a fresh catalogue needs Google ADC for generating embeddings.

```sh
MONGODB_DB=goc_e2e pnpm schema
MONGODB_DB=goc_e2e pnpm seed
MONGODB_DB=goc_e2e pnpm index
MONGODB_DB=goc_unit pnpm schema
MONGODB_DB=goc_unit pnpm seed
ZEN_TEST_USE_SEEDED_DB=1 nice -n 10 pnpm test
ZEN_TEST_USE_SEEDED_DB=1 ZEN_CATALOGUE_QA=1 ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 \
  flock /tmp/zen-heavy.lock nice -n 10 pnpm e2e
```

`MONGODB_DB` selects the database for the app, schema, seed and index commands and defaults to `goc`. Test runners select their own fixed names. With `ZEN_TEST_USE_SEEDED_DB=1`, setup uses the data in those databases directly. A production build can run before MongoDB is configured.
