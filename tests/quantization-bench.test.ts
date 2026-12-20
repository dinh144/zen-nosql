import { describe, expect, it } from "vitest";
import { localMongoUri, percentiles, recallAt10 } from "../scripts/quantization-bench.ts";

describe("quantization benchmark metrics", () => {
  it("uses nearest-rank percentiles without mutating the latency samples", () => {
    const samples = Array.from({ length: 50 }, (_, index) => 50 - index);
    expect(percentiles(samples)).toEqual({ p50: 25, p95: 48 });
    expect(samples[0]).toBe(50);
  });

  it("counts product IDs shared with the exact top 10 regardless of ordering", () => {
    const exact = Array.from({ length: 10 }, (_, index) => `P${index}`);
    expect(recallAt10(exact, exact.toReversed())).toBe(1);
    expect(recallAt10(exact, ["P8", "P2", "P2", "other"])).toBe(0.2);
    expect(recallAt10(exact, ["other"])).toBe(0);
  });
});

describe("quantization benchmark connection guard", () => {
  it.each(["mongodb://127.0.0.1:27017/?authSource=admin", "mongodb://[::1]:27017/"])(
    "accepts a numeric loopback: %s", uri => expect(localMongoUri(uri)).toBe(uri),
  );

  it.each([
    undefined,
    "mongodb://db.example/",
    "mongodb+srv://127.0.0.1/",
    "mongodb://127.0.0.1,db.example/",
    "mongodb://127.0.0.1/?proxyHost=db.example",
  ])("rejects a missing or unsafe URI: %s", uri => expect(() => localMongoUri(uri)).toThrow("numeric loopback"));
});
