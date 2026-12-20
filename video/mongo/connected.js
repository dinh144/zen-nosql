if (process.env.MONGODB_DB !== "goc_e2e" || process.env.ZEN_TEST_DB !== "goc_e2e" ||
    process.env.ZEN_E2E_FIXTURE_HAIKU !== "1") throw Error("Use the isolated video fixture");
const videoMongoUri = URL.parse(process.env.MONGODB_URI ?? "");
if (videoMongoUri?.protocol !== "mongodb:" || !["127.0.0.1", "localhost", "[::1]"].includes(videoMongoUri.hostname)) {
  throw Error("Use a single loopback MongoDB host");
}
for (const key of [...videoMongoUri.searchParams.keys()]) {
  if (["proxyhost", "proxyport"].includes(key.toLowerCase())) throw Error("MongoDB proxies are blocked");
  if (key.toLowerCase() === "directconnection") videoMongoUri.searchParams.delete(key);
}
videoMongoUri.searchParams.set("directConnection", "true");
const database = new Mongo(videoMongoUri.href).getDB("goc_e2e");
