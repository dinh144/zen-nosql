# zen

Studio matches desk accessories to a photo and a budget. See [zen on MongoDB](docs/mongodb.md) for setup, search, reservations and test isolation.

## How to verify

Run these read-only checks from the repository root with Node 26.15.0, dependencies installed via `pnpm install --frozen-lockfile` (pnpm 12.26.0), and `MONGODB_URI` in the ignored `.env` file. The driver selects `goc`. Use an account that can read the collections and list validators, indexes and Search indexes.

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
  console.log("256-D vectors", await products.countDocuments({ embedding: { $size: 256 } }))
} finally { await client.close() }'
```

The first command reports totals and non-seed counts. No buyer is eligible without an explicit `--buyer UUID`. Leave off `--apply`. The second checks both Search indexes and runs a keyword query for a mouse. Expect eight application collections with strict validation and 5,000 vectors on a fully indexed seed. For a query plan comparison, run the [seller example](docs/mongodb.md#seller-query-evidence).
