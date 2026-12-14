"use server";

import { current } from "../../lib/auth";
import { mongoEvidence } from "../../lib/evidence";

export async function inspect() {
  if (!(await current("admin"))) return null;
  return mongoEvidence().catch(() => null);
}
