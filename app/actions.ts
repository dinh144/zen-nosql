"use server";
import { cookies } from "next/headers";
import { authenticate, logout } from "../lib/auth";
export async function signIn(data: FormData) {
  return authenticate(data);
}
export async function signOut() {
  await logout();
}
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { retrieve, SearchUnavailable } from "../lib/search";
import { current } from "../lib/auth";
import { scenes } from "../lib/db";
import { aiUsageAllowed } from "../lib/ai-usage";
import { normalize, detect, parseSlots } from "../lib/vision";
import type { Scene, Slot } from "../lib/model";

export async function upload(data: FormData): Promise<Scene | null> {
  const user = await current("buyer"),
    file = data.get("file");
  if (!user || !(file instanceof File)) return null;
  const buyer = user._id;
  if (!(await aiUsageAllowed(buyer, "photo"))) return null;
  try {
    const photo = await normalize(file);
    const scene = {
      _id: crypto.randomUUID(),
      buyer,
      created: new Date(),
      slots: await detect(photo, buyer, data.get("language") === "en" ? "en" : "vi"),
    };
    await mkdir(".photos", { recursive: true, mode: 0o700 });
    const path = ".photos/" + scene._id;
    await writeFile(path, photo, { flag: "wx", mode: 0o600 });
    try {
      await scenes.insertOne(scene);
    } catch (e) {
      await unlink(path);
      throw e;
    }
    return scene;
  } catch {
    return null;
  }
}
export async function correct(id: string, slots: Slot[], remove?: number) {
  const user = await current("buyer");
  if (!user || typeof id !== "string") return null;
  try {
    const parsed = parseSlots(slots);
    if (remove !== undefined && (!Number.isInteger(remove) || remove < 0 || remove >= parsed.length))
      return null;
    const owner = { _id: id, buyer: user._id };
    if (!(await scenes.findOne(owner, { projection: { _id: 1 } })) ||
        !(await aiUsageAllowed(user._id, "correction"))) return null;
    if (remove !== undefined) {
      const remaining = parsed.filter((_, index) => index !== remove);
      // Keep the original review intact if matching fails, so retry cannot remove a second item.
      const match = remaining.length ? await retrieve(remaining, id, user._id) : { groups: [], hybrid: false };
      const scene = await scenes.findOneAndUpdate(
        { ...owner, slots: { $size: parsed.length } },
        { $set: { slots: remaining } },
        { returnDocument: "after" },
      );
      return scene && { scene, ...match };
    }
    const scene = await scenes.findOneAndUpdate(
      owner,
      { $set: { slots: parsed } },
      { returnDocument: "after" },
    );
    if (!scene) return null;
    try {
      return { scene, ...(await retrieve(scene.slots, scene._id, user._id)) };
    } catch (error) {
      if (error instanceof SearchUnavailable) return { searchUnavailable: true as const };
      throw error;
    }
  } catch {
    return null;
  }
}
import { orders } from "../lib/db";
import { cartFor } from "../lib/purchases";
import { addSet, reserve, settle } from "../lib/checkout";
import { stripeReady, stripeSession } from "../lib/stripe";
import type { Variant } from "../lib/model";
export async function add(items: Variant[]) {
  const user = await current("buyer");
  return user ? addSet(user._id, items) : null;
}
export async function historyForBuyer() {
  const user = await current("buyer");
  if (!user) return null;
  return {
    cart: await cartFor(user._id),
    orders: await orders
      .find({ buyer: user._id })
      .sort({ created: -1 })
      .limit(10)
      .toArray(),
  };
}
export async function confirm(revision: string, prefs?: { lang?: string; theme?: string }) {
  const user = await current("buyer");
  if (
    !user ||
    typeof revision !== "string" ||
    !/^[-a-f0-9]{36}$/.test(revision)
  )
    return null;
  try {
    const order = await reserve(user._id, revision);
    const url = await stripeSession(order).catch(() => null);
    if (url) (await cookies()).set("zen-return", (prefs?.lang === "en" ? "en" : "vi") + "-" +
      (prefs?.theme === "dark" ? "dark" : "light"), { path: "/paid", maxAge: 3600, httpOnly: true, sameSite: "lax" });
    return { order, url };
  } catch {
    return null;
  }
}
export async function release(id: string) {
  const user = await current("buyer");
  if (!user || typeof id !== "string" || stripeReady) return null;
  return settle(user._id, id, "cancelled");
}
import { sellerReport } from "../lib/reports";
export async function catalogPage(page: number) {
  const seller = await current("seller");
  if (!seller || !Number.isSafeInteger(page) || page < 0 || page > 500)
    return null;
  return sellerReport(seller._id, page);
}
