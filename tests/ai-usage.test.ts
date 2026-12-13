import { expect, test } from "vitest";
import { aiUsageAllowed } from "../lib/ai-usage.ts";
import { usage } from "../lib/db.ts";

test("concurrent attempts reserve exactly the operation limit", async () => {
  const buyer = crypto.randomUUID();
  try {
    const admitted = await Promise.all(
      Array.from({ length: 24 }, () => aiUsageAllowed(buyer, "catalogue")),
    );
    expect(admitted.filter(Boolean)).toHaveLength(12);
    expect(await aiUsageAllowed(buyer, "catalogue")).toBe(false);
    expect(await aiUsageAllowed(buyer, "photo")).toBe(true);
    const corrections = await Promise.all(
      Array.from({ length: 24 }, () => aiUsageAllowed(buyer, "correction")),
    );
    expect(corrections.filter(Boolean)).toHaveLength(12);
    expect(await aiUsageAllowed(buyer, "correction")).toBe(false);
    expect(await aiUsageAllowed(buyer, "photo")).toBe(true);
    await usage.updateOne({ buyer, operation: "catalogue" }, {
      $set: { "admissions.0.at": new Date(0) },
    });
    expect(await aiUsageAllowed(buyer, "catalogue")).toBe(true);
    expect(await aiUsageAllowed(buyer, "catalogue")).toBe(false);
  } finally {
    await usage.deleteMany({ buyer });
  }
});
