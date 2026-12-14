import { expect, test, vi } from "vitest";
import { compare, inspect } from "../app/admin/actions";
import { compareSearch, mongoEvidence } from "../lib/evidence";
import { validSku } from "../lib/model";
import { validCategory } from "../lib/catalogue";
import { users } from "../lib/db";

vi.mock("next/headers", () => ({ cookies: () => ({ get: () => ({ value: "fixture" }) }) }));
vi.mock("../lib/evidence", () => ({ compareSearch: vi.fn(async () => ({ keywords: [] })), mongoEvidence: vi.fn(async () => ({ sku: "G4" })) }));
vi.mock("../lib/db.ts", () => ({ users: { findOne: vi.fn() } }));

test("admin evidence requires a role-filtered session", async () => {
  for (const role of ["buyer", "seller", "admin"] as const) {
    vi.mocked(users.findOne).mockImplementation(async filter =>
      filter?.role === role ? { _id: role, email: role + "@example.test", role } : null);
    expect(await inspect()).toEqual(role === "admin" ? { sku: "G4" } : null);
    expect(await compare()).toEqual(role === "admin" ? { keywords: [] } : null);
    expect(compareSearch).toHaveBeenCalledTimes(role === "admin" ? 1 : 0);
    expect(users.findOne).toHaveBeenLastCalledWith(expect.objectContaining({ role: "admin" }));
    expect(mongoEvidence).toHaveBeenCalledTimes(role === "admin" ? 1 : 0);
  }
});

test("query validators reject non-scalar values without database access", () => {
  expect(validSku({ $ne: "" })).toBe(false);
  expect(validCategory(["lamp"])).toBe(false);
});
