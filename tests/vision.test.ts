import { test, expect } from "vitest";
import { parseSlots, normalize } from "../lib/vision";
test("discard pricing and reject invalid geometry or categories", () => {
  const slot = {
    category: "lamp",
    box: [0, 0.1, 1, 0.9],
    attributes: "oak",
    uncertain: true,
  };
  expect(parseSlots([{ ...slot, sku: "bad", price: 1 }])).toEqual([slot]);
  expect(() => parseSlots([{ ...slot, box: [1, 0, 0, 1] }])).toThrow();
  expect(() => parseSlots([{ ...slot, category: "bad" }])).toThrow();
});
test("reject disguised uploads", async () => {
  await expect(
    normalize(new File(["invalid"], "x.png", { type: "image/png" })),
  ).rejects.toThrow();
});
