"use server";
import { authenticate, logout } from "../lib/auth";
export async function signIn(data: FormData) {
  return authenticate(data);
}
export async function signOut() {
  await logout();
}
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { retrieve } from "../lib/search";
import { current } from "../lib/auth";
import { scenes, usage } from "../lib/db";
import { normalize, detect, parseSlots } from "../lib/vision";
import type { Scene, Slot } from "../lib/model";

export async function upload(data: FormData): Promise<Scene | null> {
  const user = await current("buyer"),
    file = data.get("file");
  if (!user || !(file instanceof File)) return null;
  const buyer = user._id;
  if (
    (await usage.countDocuments({
      buyer,
      created: { $gt: new Date(Date.now() - 3600000) },
    })) >= 12
  )
    return null;
  try {
    const photo = await normalize(file);
    const scene = {
      _id: crypto.randomUUID(),
      buyer,
      created: new Date(),
      slots: await detect(photo, buyer),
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
export async function correct(id: string, slots: Slot[]) {
  const user = await current("buyer");
  if (!user || typeof id !== "string") return null;
  try {
    const scene = await scenes.findOneAndUpdate(
      { _id: id, buyer: user._id },
      { $set: { slots: parseSlots(slots) } },
      { returnDocument: "after" },
    );
    return scene ? { scene, ...(await retrieve(scene.slots)) } : null;
  } catch {
    return null;
  }
}
