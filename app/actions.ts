"use server";
import { cookies } from "next/headers";
import { authenticate, logout } from "../lib/auth";
export async function signIn(data: FormData) {
  return authenticate(data);
}
export async function signOut() {
  await logout();
}
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import sharp from "sharp";
import { retrieve, SearchUnavailable } from "../lib/search";
import { embedImage } from "../lib/embed";
import { current } from "../lib/auth";
import { scenes } from "../lib/db";
import { normalize, detect } from "../lib/vision";
import { formFields } from "../lib/forms/fields";
import { photoUploadInput, sceneCorrectionInput } from "../lib/forms/studio";
import { reserveInput, releaseInput } from "../lib/forms/commerce";
import { sellerPageInput } from "../lib/forms/queries";
import type { Scene, Slot } from "../lib/model";

export async function upload(data: FormData): Promise<Scene | null> {
  const user = await current("buyer");
  const fields = formFields(data, ["file", "language"]);
  const parsed = photoUploadInput(fields.language === "en" ? "en" : "vi").safeParse(fields);
  if (!user || !parsed.success) return null;
  const { file, language } = parsed.data;
  const buyer = user._id;
  try {
    const photo = await normalize(file);
    const scene = {
      _id: crypto.randomUUID(),
      buyer,
      created: new Date(),
      slots: await detect(photo, buyer, language),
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
const cropVectors = new Map<string, Promise<number[]>>();

function matchScene(slots: Slot[], id: string, buyer: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) return retrieve(slots, id, buyer);
  let photo: Promise<{ source: ReturnType<typeof sharp>; width: number; height: number }> | undefined;
  const loadPhoto = async () => {
    const source = sharp(await readFile(".photos/" + id), { limitInputPixels: 1400 * 1400 });
    const { width, height, format } = await source.metadata();
    if (format !== "jpeg" || !width || !height) throw Error("Invalid scene photo");
    return { source, width, height };
  };
  return retrieve(slots, id, buyer, { crops: async (index, token) => {
    const box = slots[index].box;
    const key = JSON.stringify([buyer, id, box]);
    let pending = cropVectors.get(key);
    if (!pending) {
      if (!token) return null;
      pending = (async () => {
        const { source, width, height } = await (photo ??= loadPhoto());
        const [x1, y1, x2, y2] = box;
        const padX = (x2 - x1) * 0.1;
        const padY = (y2 - y1) * 0.1;
        const left = Math.max(0, Math.floor((x1 - padX) * width));
        const top = Math.max(0, Math.floor((y1 - padY) * height));
        const right = Math.min(width, Math.ceil((x2 + padX) * width));
        const bottom = Math.min(height, Math.ceil((y2 + padY) * height));
        const jpeg = await source.clone().extract({ left, top, width: right - left, height: bottom - top }).jpeg().toBuffer();
        return embedImage(jpeg, token, buyer, "correction");
      })();
      if (cropVectors.size >= 256) cropVectors.delete(cropVectors.keys().next().value!);
      cropVectors.set(key, pending);
    }
    return pending.catch(() => {
      if (cropVectors.get(key) === pending) cropVectors.delete(key);
      return null;
    });
  } });
}

export async function correct(id: string, slots: Slot[], remove?: number) {
  const user = await current("buyer");
  const input = sceneCorrectionInput().safeParse({ id, slots, remove });
  if (!user || !input.success) return null;
  const parsed = input.data.slots;
  try {
    const owner = { _id: id, buyer: user._id };
    if (!(await scenes.findOne(owner, { projection: { _id: 1 } }))) return null;
    if (remove !== undefined) {
      const remaining = parsed.filter((_, index) => index !== remove);
      // Keep the original review intact if matching fails, so retry cannot remove a second item.
      const match = remaining.length ? await matchScene(remaining, id, user._id) : { groups: [], hybrid: false };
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
      return { scene, ...(await matchScene(scene.slots, scene._id, user._id)) };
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
import { expiredStripeState, stripeReady, stripeSession } from "../lib/stripe";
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
export async function confirm(revision: string, prefs?: { lang?: string; theme?: string }, cash = false) {
  const user = await current("buyer");
  if (!user || !reserveInput(prefs?.lang === "en" ? "en" : "vi").safeParse({ revision }).success) return null;
  try {
    const order = await reserve(user._id, revision);
    const url = cash ? null : await stripeSession(order).catch(() => null);
    if (url) (await cookies()).set("zen-return", (prefs?.lang === "en" ? "en" : "vi") + "-" +
      (prefs?.theme === "dark" ? "dark" : "light"), { path: "/paid", maxAge: 3600, httpOnly: true, sameSite: "lax" });
    return { order, url };
  } catch {
    return null;
  }
}
export async function release(id: string) {
  const user = await current("buyer");
  if (!user || !releaseInput().safeParse({ id }).success) return null;
  if (!stripeReady) return settle(user._id, id, "cancelled");
  const order = await orders.findOne({ _id: id, buyer: user._id });
  if (order?.state !== "held") return order;
  if (!order.stripeSession && (order.stripeStarted !== false || order.stripeRecoveryAfter)) return null;
  const state = await expiredStripeState(order).catch(() => null);
  return state && settle(user._id, id, state === "expired" ? "cancelled" : state, new Date(), order);
}
import { sellerReport } from "../lib/reports";
export async function catalogPage(page: number) {
  const seller = await current("seller");
  if (!seller || !sellerPageInput().safeParse(page).success)
    return null;
  return sellerReport(seller._id, page);
}
