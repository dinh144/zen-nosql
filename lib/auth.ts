import { authInput, type AuthError } from "./forms/commerce.ts";
import { formFields } from "./forms/fields.ts";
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
export async function authenticate(data: FormData): Promise<{ account: Account } | { error: AuthError }> {
  const fields = formFields(data, ["email", "password", "mode", "confirmation"]);
  const parsed = authInput().safeParse(fields);
  if (!parsed.success) {
    const field = parsed.error.issues[0].path[0];
    return { error: field === "email" || field === "password" ? field : "credentials" };
  }
  const { email, password, mode } = parsed.data;
  if (mode === "register" && fields.confirmation !== password) return { error: "confirmation" };
  const user = await users.findOne({ email });
  const hash = await passwordHash(password, user?.hash?.split(".")[0]);
  const token = randomBytes(32).toString("hex"),
    maxAge = 7 * 86400;
  const session = {
    session: digest(token),
    expires: new Date(Date.now() + maxAge * 1000),
  };
  if (mode === "register") {
    if (user) return { error: "registered" };
    try {
      await users.insertOne({
        _id: crypto.randomUUID(),
        email,
        role: "buyer",
        hash,
        ...session,
      });
    } catch (e) {
      if ((e as { code: number }).code === 11000) return { error: "registered" };
      throw e;
    }
  } else if (
    mode === "login" &&
    user?.hash &&
    timingSafeEqual(Buffer.from(hash), Buffer.from(user.hash))
  ) {
    // A password rotation during verification must also invalidate this login.
    const result = await users.updateOne({ _id: user._id, hash: user.hash }, { $set: session });
    if (!result.matchedCount) return { error: "credentials" };
  } else return { error: "credentials" };
  const secure = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set("zen", token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge,
  });
  const account = await current();
  return account ? { account } : { error: "credentials" };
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
