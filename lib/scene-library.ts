import { scenes } from "./db.ts";
import type { Scene, Category } from "./model.ts";

export function recentScenes(buyer: string) {
  return scenes.find<Pick<Scene, "_id" | "created"> & { slots: { category: Category }[] }>(
    { buyer }, { projection: { _id: 1, created: 1, "slots.category": 1 } },
  ).sort({ created: -1 }).limit(10);
}

export async function ownedScene(buyer: string, id: unknown) {
  if (typeof id !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return null;
  return scenes.findOne({ buyer, _id: id });
}
