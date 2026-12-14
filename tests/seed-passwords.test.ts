import { afterAll, beforeAll, expect, test } from "vitest";
import { client, users } from "../lib/db.ts";
import { passwordHash, seedPasswords } from "../lib/password.ts";

const roles = ["buyer", "seller", "admin"] as const;
const accounts = roles.map(role => {
  const _id = crypto.randomUUID();
  return { _id, role, email: _id + "@example.test" };
});
const passwords = {
  buyer: crypto.randomUUID(),
  seller: crypto.randomUUID(),
  admin: crypto.randomUUID(),
};
const filter = { _id: { $in: accounts.map(user => user._id) } };

const hashes = new Map<string, string>();

beforeAll(async () => {
  await users.insertMany(accounts);
  await seedPasswords(users, accounts, passwords);
  for (const { _id } of accounts) hashes.set(_id, (await users.findOne({ _id }))!.hash!);
});

afterAll(async () => {
  try {
    await users.deleteMany(filter);
  } finally {
    await client.close();
  }
});

test("demo passwords must be distinct and complete", async () => {
  await expect(seedPasswords(users, accounts, { ...passwords, admin: passwords.buyer }))
    .rejects.toThrow("distinct");
  await expect(seedPasswords(users, accounts, { ...passwords, seller: undefined }))
    .rejects.toThrow("distinct");
});

test("each role can use its seeded password", async () => {
  await Promise.all(accounts.map(async ({ _id, role }) => {
    const hash = hashes.get(_id)!;
    expect(await passwordHash(passwords[role], hash.split(".")[0])).toBe(hash);
  }));
});

test("rotation revokes only changed sessions", async () => {
  for (const { _id } of accounts) {
    await users.updateOne({ _id }, { $set: { session: _id, expires: new Date(Date.now() + 60000) } });
  }
  const rotated = { ...passwords, seller: crypto.randomUUID() };
  await seedPasswords(users, accounts, rotated);
  for (const { _id, role } of accounts) {
    const user = (await users.findOne({ _id }))!;
    if (role === "seller") {
      expect(user.hash).not.toBe(hashes.get(_id));
      expect(await passwordHash(rotated.seller, user.hash!.split(".")[0])).toBe(user.hash);
      expect(user).not.toHaveProperty("session");
      expect(user).not.toHaveProperty("expires");
    } else {
      expect(user.hash).toBe(hashes.get(_id));
      expect(user.session).toBe(_id);
    }
  }
});
