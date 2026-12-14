const loopback = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function fixtureMongoUri(value) {
  const uri = typeof value === "string" ? URL.parse(value) : null;
  if (uri?.protocol !== "mongodb:" || !loopback.has(uri.hostname)) {
    throw new Error("Fixture mode requires a single loopback MongoDB host. Atlas and remote replicas are blocked.");
  }
  // Prevent replica discovery from connecting to an advertised remote host.
  for (const key of [...uri.searchParams.keys()]) {
    const name = key.toLowerCase();
    if (name === "proxyhost" || name === "proxyport") {
      throw new Error("MongoDB proxies are blocked in fixture mode.");
    }
    if (name === "directconnection") uri.searchParams.delete(key);
  }
  uri.searchParams.set("directConnection", "true");
  return uri.href;
}

// Deny browser egress, including remote fonts, images and redirects.
export const fixtureBrowserProxy = {
  server: "http://127.0.0.1:1",
  bypass: "127.0.0.1,localhost,[::1]",
};

export function fixtureFetch(fetchLocal, mock) {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const result = mock(url, init);
    if (result !== undefined) return result;
    if (!["http:", "https:"].includes(url.protocol) || !loopback.has(url.hostname)) {
      throw new Error("Outbound HTTP blocked in fixture mode: " + url.origin);
    }
    return fetchLocal(input, { ...init, redirect: "manual" });
  };
}
