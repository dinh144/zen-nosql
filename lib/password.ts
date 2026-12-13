import { argon2, randomBytes } from "node:crypto";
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
