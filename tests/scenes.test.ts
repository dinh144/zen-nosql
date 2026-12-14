import { afterAll, expect, test } from "vitest";
import { client, scenes } from "../lib/db.ts";
import { ownedScene, recentScenes } from "../lib/scene-library.ts";

afterAll(() => client.close());

test("photos are owner scoped, newest first, bounded and projected", async () => {
  const buyer = crypto.randomUUID();
  const rows = Array.from({ length: 11 }, (_, i) => ({
    _id: crypto.randomUUID(), buyer, created: new Date(Date.now() - i * 1000),
    slots: [{ category: "lamp" as const, uncertain: false, attributes: "private", box: [0, 0, 0.5, 0.5] }],
  }));
  try {
    await scenes.insertMany(rows);
    const found = await recentScenes(buyer).toArray();
    expect(found.map((row) => row._id)).toEqual(rows.slice(0, 10).map((row) => row._id));
    expect(found[0].slots).toEqual([{ category: "lamp" }]);
    expect(found[0]).not.toHaveProperty("buyer");
    expect(await ownedScene(buyer, rows[2]._id)).toEqual(rows[2]);
    expect(await ownedScene(crypto.randomUUID(), rows[2]._id)).toBeNull();
    expect(await ownedScene(buyer, { $ne: "" })).toBeNull();
    const { queryPlanner, executionStats } = await recentScenes(buyer).explain("executionStats");
    expect(JSON.stringify(queryPlanner.winningPlan)).toContain("buyer_1_created_-1");
    expect(executionStats.totalDocsExamined).toBe(10);
  } finally {
    await scenes.deleteMany({ buyer });
  }
});
