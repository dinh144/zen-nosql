import { afterAll, expect, test } from "vitest";
import { client, users } from "../lib/db.ts";
import { passwordHash, seedPasswords } from "../lib/password.ts";

afterAll(() => client.close());

test("demo passwords are distinct and rotation revokes only changed sessions", async () => {
  const roles = ["buyer", "seller", "admin"] as const;
  const accounts = roles.map((role) => {
    const _id = crypto.randomUUID();
    return { _id, role, email: _id + "@example.test" };
  });
  const passwords = {
    buyer: crypto.randomUUID(),
    seller: crypto.randomUUID(),
    admin: crypto.randomUUID(),
  };
  const filter = { _id: { $in: accounts.map((user) => user._id) } };
  try {
    await users.insertMany(accounts);
    await expect(seedPasswords(users, accounts, { ...passwords, admin: passwords.buyer }))
      .rejects.toThrow("distinct");
    await expect(seedPasswords(users, accounts, { ...passwords, seller: undefined }))
      .rejects.toThrow("distinct");
    await seedPasswords(users, accounts, passwords);
    const hashes = new Map<string, string>();
    for (const { _id, role } of accounts) {
      const hash = (await users.findOne({ _id }))!.hash!;
      expect(await passwordHash(passwords[role], hash.split(".")[0])).toBe(hash);
      hashes.set(_id, hash);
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
  } finally {
    await users.deleteMany(filter);
  }
});
