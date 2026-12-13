import { argon2, randomBytes } from "node:crypto";
import type { Collection } from "mongodb";
import type { Role, User } from "./model.ts";
export function passwordHash(
  password: string,
  salt = randomBytes(16).toString("hex"),
) {
  return new Promise<string>((resolve, reject) =>
    argon2(
      "argon2id",
      {
        message: password,
        nonce: Buffer.from(salt, "hex"),
        parallelism: 1,
        tagLength: 32,
        memory: 19456,
        passes: 2,
      },
      (err, key) =>
        err ? reject(err) : resolve(salt + "." + key.toString("hex")),
    ),
  );
}

export async function seedPasswords(
  users: Collection<User>,
  accounts: Pick<User, "_id" | "email" | "role">[],
  passwords: Record<Role, string | undefined>,
) {
  const values = Object.values(passwords);
  if (values.every((value) => !value)) return;
  if (values.some((value) => !value || value.length < 10 || value.length > 128) ||
      new Set(values).size !== 3)
    throw Error("Expected three distinct demo passwords of 10–128 characters");

  for (const { _id, email, role } of accounts) {
    const account = await users.findOne({ _id, email, role }, { projection: { hash: 1 } });
    if (!account) throw Error("Unexpected demo account " + _id);
    const password = passwords[role]!;
    if (account.hash && await passwordHash(password, account.hash.split(".")[0]) === account.hash)
      continue;
    await users.updateOne(
      { _id, email, role },
      { $set: { hash: await passwordHash(password) }, $unset: { session: "", expires: "" } },
    );
  }
}
