"use server";

import { current } from "../../lib/auth";
import { compareSearch, lastUnitRace, mongoEvidence } from "../../lib/evidence";

export async function inspect() {
  if (!(await current("admin"))) return null;
  return mongoEvidence().catch(() => null);
}

export async function compare() {
  const admin = await current("admin");
  if (!admin) return null;
  return compareSearch(admin._id).catch(() => null);
}

export async function race() {
  if (!(await current("admin"))) return null;
  return lastUnitRace().catch(() => null);
}
