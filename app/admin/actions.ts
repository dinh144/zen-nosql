"use server";

import { validCategory } from "../../lib/catalogue";
import { current } from "../../lib/auth";
import { compareSearch, lastUnitRace, mongoEvidence } from "../../lib/evidence";

export async function inspect() {
  if (!(await current("admin"))) return null;
  return mongoEvidence().catch(() => null);
}

export async function compare(_previous: unknown, form: FormData) {
  const admin = await current("admin");
  if (!admin) return null;
  const category = form.get("category");
  const label = form.get("label");
  if (typeof category !== "string" || !validCategory(category) ||
      typeof label !== "string" || !label.trim() || label.length > 120) return null;
  return compareSearch(admin._id, label.trim(), category).catch(() => null);
}

export async function race() {
  if (!(await current("admin"))) return null;
  return lastUnitRace().catch(() => null);
}
