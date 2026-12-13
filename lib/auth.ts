import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { users } from "./db.ts";
import type { Role, Account } from "./model.ts";

import { passwordHash } from "./password.ts";
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function current(role?: Role): Promise<Account | null> {
  const token = (await cookies()).get("zen")?.value;
  if (!token) return null;
  const user = await users.findOne({
    session: digest(token),
    expires: { $gt: new Date() },
    ...(role ? { role } : {}),
  });
  return user ? { _id: user._id, email: user.email, role: user.role } : null;
}
export async function authenticate(data: FormData) {
  const email = String(data.get("email")).trim().toLowerCase(),
    password = data.get("password");
  if (
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    email.length > 254 ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  )
    return null;
  const user = await users.findOne({ email });
  const hash = await passwordHash(password, user?.hash?.split(".")[0]);
  const token = randomBytes(32).toString("hex"),
    maxAge = 7 * 86400;
  const session = {
    session: digest(token),
    expires: new Date(Date.now() + maxAge * 1000),
  };
  if (data.get("mode") === "register" && !user) {
    try {
      await users.insertOne({
        _id: crypto.randomUUID(),
        email,
        role: "buyer",
        hash,
        ...session,
      });
    } catch (e) {
      if ((e as { code: number }).code === 11000) return null;
      throw e;
    }
  } else if (
    data.get("mode") === "login" &&
    user?.hash &&
    timingSafeEqual(Buffer.from(hash), Buffer.from(user.hash))
  ) {
    // A password rotation during verification must also invalidate this login.
    const result = await users.updateOne({ _id: user._id, hash: user.hash }, { $set: session });
    if (!result.matchedCount) return null;
  } else return null;
  const secure = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set("zen", token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge,
  });
  return current();
}
export async function logout() {
  const jar = await cookies(),
    token = jar.get("zen")?.value;
  if (token)
    await users.updateOne(
      { session: digest(token) },
      { $unset: { session: "", expires: "" } },
    );
  jar.delete("zen");
}
