import { beforeEach, expect, test, vi } from "vitest";
import { authenticate } from "../lib/auth.ts";

const { findOne, insertOne } = vi.hoisted(() => ({ findOne: vi.fn(), insertOne: vi.fn() }));
vi.mock("../lib/db.ts", () => ({ users: { findOne, insertOne } }));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

const password = crypto.randomUUID();
function attempt(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ email: "person@example.test", password, mode: "register", confirmation: password, ...fields }))
    data.append(key, value);
  return authenticate(data);
}

beforeEach(() => vi.resetAllMocks());

test.each([
  [{ email: "not-an-email" }, "email"],
  [{ password: "short" }, "password"],
  [{ confirmation: "other" }, "confirmation"],
] as const)("rejects invalid registration before accessing accounts: %o", async (fields, error) => {
  expect(await attempt(fields)).toEqual({ error });
  expect(findOne).not.toHaveBeenCalled();
});

test("an existing address and a concurrent signup both return registered", async () => {
  findOne.mockResolvedValueOnce({ email: "person@example.test" }).mockResolvedValueOnce(null);
  insertOne.mockRejectedValueOnce({ code: 11000 });
  expect(await attempt({})).toEqual({ error: "registered" });
  expect(await attempt({})).toEqual({ error: "registered" });
  expect(insertOne).toHaveBeenCalledTimes(1);
});

test("sign-in does not distinguish unknown email from incorrect password", async () => {
  findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ hash: "0".repeat(32) + "." + "0".repeat(64) });
  for (let index = 0; index < 2; index++) expect(await attempt({ mode: "login" })).toEqual({ error: "credentials" });
});
