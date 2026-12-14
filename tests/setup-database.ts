import { fixtureMongoUri } from "../e2e/fixture-network.mjs";
import { setTimeout } from "node:timers/promises";
import { BSON, MongoClient, type Db } from "mongodb";
import { catalogueIndexes, ensureCatalogueIndexes } from "../lib/catalogue-indexes.ts";
import { applyDatabaseSchema } from "../lib/schema.ts";
import type { Product } from "../lib/model.ts";

const collections = ["aiUsage", "carts", "inventory", "orders", "products", "scenes", "sellers", "users"];

async function copySnapshot(source: Db, target: Db) {
  const name = target.databaseName;
  const metadata = await source.listCollections({ name: { $in: collections }, type: "collection" }, { nameOnly: false }).toArray();
  if (metadata.length !== collections.length) throw Error("Run pnpm schema and seed goc before testing");

  const indexes = await Promise.all(collections.map(async collection => {
    const specs = await source.collection(collection).listIndexes().toArray();
    return specs.filter(index => index.name !== "_id_").map(({ v, ns, ...index }) => index);
  }));
  const hash = async (db: typeof source): Promise<string> => (await db.command({ dbHash: 1, collections })).md5;
  const sourceHash = await hash(source);
  const signature = BSON.EJSON.stringify({
    sourceHash,
    options: collections.map(name => metadata.find(collection => collection.name === name)!.options),
    indexes,
    search: name === "goc_e2e" ? catalogueIndexes : [],
  });
  const markers = target.collection<{ _id: string; signature: string; hash: string }>("_testSetup");
  const marker = await markers.findOne({ _id: "snapshot" });

  if (marker?.signature === signature && marker.hash === await hash(target)) {
    console.log("Reusing " + name + " snapshot");
  } else {
    await target.dropDatabase();
    for (const [i, collection] of collections.entries()) {
      await target.createCollection(collection, metadata.find(entry => entry.name === collection)!.options);
      await source.collection(collection).aggregate([{ $out: { db: name, coll: collection } }]).toArray();
      if (indexes[i].length) await target.collection(collection).createIndexes(indexes[i]);
    }
    if (sourceHash !== await hash(source)) throw Error("goc changed during the test copy. Retry the test run.");
    await markers.insertOne({ _id: "snapshot", signature, hash: await hash(target) });
    console.log("Copied goc to " + name);
  }
}

export default async function setupDatabase() {
  const name = process.env.MONGODB_DB;
  if ((name !== "goc_e2e" && name !== "goc_unit") || name !== process.env.ZEN_TEST_DB) {
    throw Error("Expected an isolated test database");
  }

  const uri = process.env.ZEN_E2E_FIXTURE_HAIKU === "1"
    ? fixtureMongoUri(process.env.MONGODB_URI) : process.env.MONGODB_URI!;
  await using client = await new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }).connect();
  const source = client.db("goc");
  const target = client.db(name);
  const products = target.collection<Product>("products");
  if (process.env.ZEN_TEST_USE_SEEDED_DB === "1") {
    if (!await products.findOne({ _id: "P0" }, { projection: { _id: 1 } })) {
      throw Error("Seed " + name + " before running with ZEN_TEST_USE_SEEDED_DB=1");
    }
    console.log("Using directly seeded " + name);
  } else {
    await copySnapshot(source, target);
  }

  await applyDatabaseSchema(target);

  if (name === "goc_e2e") {
    await ensureCatalogueIndexes(products);
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      const listed = await products.listSearchIndexes().toArray();
      if (catalogueIndexes.every(index => listed.some(row => row.name === index.name && "queryable" in row && row.queryable === true && "status" in row && row.status === "READY"))) return;
      await setTimeout(1000);
    }
    throw Error("Search indexes did not become ready on " + name);
  }
}

if (import.meta.main) await setupDatabase();
