# zen

Studio matches desk accessories to a photo and a budget. See [zen on MongoDB](docs/mongodb.md) for setup, search, reservations and test isolation.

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
