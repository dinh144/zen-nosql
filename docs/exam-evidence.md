# NoSQL exam evidence

Verified on 14 December 2026 at `75bf673` against the seeded `goc_e2e` replica set. The numbered commands run together in the block below. Use the screen references on a test instance only. For the admin checks, open **MongoDB evidence** at `/admin?lang=en#mongodb-evidence`. Counts, amounts, stock and ranks can change with the data.

| Course topic | Screen and action | Source at this revision | Command in the block | Observed output and interpretation |
| --- | --- | --- | --- | --- |
| Schema design, embedding and references | Seller U3 → `/seller/inventory?lang=en&sku=G4` → expand Tia | `app/seller/inventory/page.tsx:24`, `lib/model.ts:28–40`, `lib/reports.ts:137–155` | 1 · `products.findOne` and `inventory.findOne` | `P4 U3 G4 G4` — P4 references seller U3 and embeds variant G4 with its price. The same SKU keys a separate stock document so reservations can update counters independently. |
| Multikey index and explain | Admin → Run check → Shop orders · explain | `lib/schema.ts:116`, `lib/reports.ts:160–171`, `lib/evidence.ts:105–123` | 2 · `mongoEvidence()` → `e.plan` | `lines.seller_1_created_-1 10 10` — winning index, documents examined and results returned. The index covers the seller key inside the lines array and orders matches newest first. |
| Aggregation | Admin → `/admin?lang=en&end=2026-12-13` → Paid orders, Gross sales, Sales by shop and Best sellers. Leave test sales included. | `app/admin/page.tsx:91–135`, `lib/reports.ts:25–91` | 3 · `adminReport(new Date(), "2026-12-13")` | `7 17716 17662470000 5 5` — seven Vietnam dates, paid or shipped orders, gross VND, ranked shops and SKUs. The daily facet counts orders before the ranking branches unwind lines. |
| Transactions and rollback | Admin → Run check → Test hold | `app/admin/evidence.tsx:49–57`, `lib/evidence.ts:30–45`, `lib/checkout.ts:45–79` | 4 · `e.stock` and `e.afterRollback` from check 2 | `100 99 100 0 1 0` — available then held, each before, during and after abort. The preview uses checkout’s guarded write and creates no order. |
| Concurrent last-unit race | Admin → Run last-unit race | `app/admin/evidence.tsx:63–81`, `lib/evidence.ts:10–27`, `lib/checkout.ts:45–48` | 5 · `lastUnitRace()` and `inventory.countDocuments` | `1 1 0 1 0` — one commit, one conflict, zero available, one held, zero temporary records left. Both transactions require sufficient available stock. |
| Hybrid text and vector search | Admin → Run check → Product search | `app/admin/evidence.tsx:24–38`, `lib/search.ts:8–53`, `lib/evidence.ts:75–96` | 6 · `e.retrieval` from check 2 | `G4 true 1 1` — G4 matched through `$rankFusion` with rank 1 from both `$search` and `$vectorSearch`. This uses its stored vector and proves index execution only. |
| Input and document validation | Seller → `/seller/inventory?lang=en&sku=bad%2Fsku` → Invalid SKU. The database check runs separately. | `app/seller/inventory/page.tsx:23–24,41`, `lib/model.ts:23–26`, `lib/schema.ts:4,64,105–109` | 7 · `validSku` and a negative `inventory.insertOne` in an aborted transaction | `true false` then `121` — the app accepts G4 and rejects a slash. MongoDB independently rejects negative stock with document validation failure. |
| Retention and references | Admin → note below MongoDB evidence. Buyer → `/scenes?lang=en` → My photos | `app/admin/page.tsx:115`, `app/scenes/page.tsx:38`, `app/actions.ts:25–40`, `lib/vision.ts:47–62`, `lib/auth.ts:70–78` | 8 · `scenes.indexes()`, remove a synthetic user and count its scenes inside an aborted transaction | `false 1 1` — no scene TTL, one user removed, one scene remains. Logout clears the session. The app stores normalized JPEGs separately in `.photos` without automatic expiry. Restore needs paired file and database backups. This check creates no photo. |

## Studio TTL evidence

After `pnpm schema`, run `db.studioIntents.getIndexes()` in mongosh on the selected test database. The single-field index on `expiresAt` has `expireAfterSeconds: 0`. Each saved interpretation sets its own deadline seven days ahead. Expired entries are ignored immediately even if the TTL monitor has yet to remove them. Repeat a free-form request with the same buyer and context after restarting the server. The admin AI cost view counts a reused interpretation as a cache hit with zero interpretation cost. Search and inventory are checked again.

## Reproduce the table

Run from the repository root with Bash, Node 26, installed dependencies, a local MongoDB URI in `.env` and the seeded test database with validators and queryable `words` and `visual` indexes. Follow the [isolated setup](../README.md#run-tests-with-isolated-data) to populate `goc_e2e`. The command explicitly selects that database and checks the name before running any queries. The race removes its temporary SKU. Both validation and deletion probes roll back.

```bash
(
set -eu
MONGODB_DB=goc_e2e flock /tmp/zen-heavy.lock nice -n 10 node --env-file=.env --input-type=module <<'JS'
import { client, db, products, inventory, scenes, users } from "./lib/db.ts"
import { lastUnitRace, mongoEvidence } from "./lib/evidence.ts"
import { adminReport } from "./lib/reports.ts"
import { validSku } from "./lib/model.ts"
if (db.databaseName !== "goc_e2e") throw Error("Wrong database")
try {
  // 1
  const p = await products.findOne({"variants.sku":"G4"})
  console.log(p._id, p.seller, p.variants[0].sku, (await inventory.findOne({_id:"G4"}))._id)
  // 2
  const e = await mongoEvidence()
  console.log(e.plan.index, e.plan.examined, e.plan.returned)
  // 3
  const r = await adminReport(new Date(), "2026-12-13")
  console.log(r.days.length, r.days.reduce((n,d)=>n+d.count,0),
    r.days.reduce((n,d)=>n+d.amount,0), r.shops.length, r.top.length)
  // 4
  console.log(e.stock.available, e.stock.nextAvailable, e.afterRollback.available,
    e.stock.held, e.stock.nextHeld, e.afterRollback.held)
  // 5
  const race = await lastUnitRace()
  console.log(race.wins, race.conflicts, race.available, race.held,
    await inventory.countDocuments({_id:race.sku}))
  // 6
  console.log(e.sku, e.retrieval.hybrid, e.retrieval.words, e.retrieval.visual)
  // 7
  console.log(validSku("G4"), validSku("bad/sku"))
  const session = client.startSession()
  session.startTransaction()
  try { await inventory.insertOne({_id:crypto.randomUUID(),available:-1,held:0},{session}) }
  catch (err) { console.log(err.code) }
  finally { await session.abortTransaction(); await session.endSession() }
  // 8
  const ttl = (await scenes.indexes()).some(i=>"expireAfterSeconds" in i)
  const id = crypto.randomUUID()
  await client.withSession(async session => {
    session.startTransaction()
    try {
      await users.insertOne({_id:id,email:id+"@example.test",role:"buyer"},{session})
      await scenes.insertOne({_id:id,buyer:id,created:new Date(),slots:[]},{session})
      const result = await users.deleteOne({_id:id},{session})
      console.log(ttl, result.deletedCount, await scenes.countDocuments({buyer:id},{session}))
    } finally { await session.abortTransaction() }
  })
} finally { await client.close() }
JS
)
```
