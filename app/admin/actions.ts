"use server";

import { adminComparisonInput } from "../../lib/forms/queries";
import { formFields } from "../../lib/forms/fields";
import { current } from "../../lib/auth";
import { compareSearch, lastUnitRace, mongoEvidence } from "../../lib/evidence";

export async function inspect() {
  if (!(await current("admin"))) return null;
  return mongoEvidence().catch(() => null);
}

export async function compare(_previous: unknown, form: FormData) {
  const admin = await current("admin");
  if (!admin) return null;
  const parsed = adminComparisonInput().safeParse(formFields(form, ["category", "label"]));
  if (!parsed.success) return null;
  const result = await compareSearch(admin._id, parsed.data.label, parsed.data.category).catch(() => null);
  return result && { ...result, ...parsed.data };
}

export async function race() {
  if (!(await current("admin"))) return null;
  return lastUnitRace().catch(() => null);
}
