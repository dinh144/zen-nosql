import { Collection } from "mongodb";
import { fixtureMongoUri } from "../../e2e/fixture-network.mjs";

if (process.env.MONGODB_DB !== "goc_e2e" || process.env.ZEN_TEST_DB !== "goc_e2e" ||
    process.env.ZEN_E2E_FIXTURE_HAIKU !== "1") throw Error("Video capture must use the isolated goc_e2e fixture");
process.env.MONGODB_URI = fixtureMongoUri(process.env.MONGODB_URI);
await import("../../e2e/haiku-fixture.mjs");

if (process.env.ZEN_AUTOEMBED === "1") {
  const listSearchIndexes = Collection.prototype.listSearchIndexes;
  Collection.prototype.listSearchIndexes = function (name, options) {
    if (this.dbName === "goc_e2e" && this.collectionName === "products" && name === "semantic") {
      return { next: async () => ({ status: "READY", queryable: true }) };
    }
    return listSearchIndexes.call(this, name, options);
  };

  const aggregate = Collection.prototype.aggregate;
  Collection.prototype.aggregate = function (pipeline, options) {
    const operator = pipeline[0]?.$rankFusion ? "$rankFusion" : "$scoreFusion";
    const fusion = pipeline[0]?.[operator];
    const branches = fusion?.input.pipelines;
    if (this.dbName === "goc_e2e" && this.collectionName === "products" && branches?.semantic) {
      if (!branches.visual) throw Error("Fixture semantic branch requires a local vector");
      const localVisual = branches.visual[0].$vectorSearch;
      pipeline = [{ [operator]: { ...fusion, input: { ...fusion.input, pipelines: { ...branches,
        semantic: [{ $vectorSearch: { ...localVisual, queryVector: [...localVisual.queryVector].reverse() } }],
      } } } }, ...pipeline.slice(1)];
    }
    return aggregate.call(this, pipeline, options);
  };
}
