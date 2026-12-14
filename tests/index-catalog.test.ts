import { expect, test, vi } from "vitest";

test("a delayed embedding cannot overwrite migrated text or a newly stored vector", async () => {
  const updateMany = vi.fn();
  vi.doMock("../lib/db.ts", () => ({
    client: { close: vi.fn() },
    products: {
      listSearchIndexes: () => ({ toArray: async () => [{ name: "words" }, { name: "visual" }] }),
      find: () => [{ _id: "P12", description: "old" }],
      updateMany, countDocuments: async () => 1,
    },
  }));
  vi.doMock("../lib/embed.ts", () => ({ adc: async () => "token", embed: async () => [1] }));
  await import("../lib/index-catalog.ts");
  expect(updateMany).toHaveBeenCalledWith({
    _id: { $in: ["P12"] }, description: "old", embedding: { $exists: false },
  }, { $set: { embedding: [1] } });
});
