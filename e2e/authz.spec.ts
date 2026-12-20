import { expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { test as base } from "./fixtures";
import { carts, client, inventory, orders, products, scenes, sellers, users } from "../lib/db.ts";
import { requote } from "../lib/purchases.ts";
import { changeAvailable } from "../lib/stock.ts";
import type { Role } from "../lib/model.ts";

type Actor = "A" | "B" | "S1" | "S2" | "admin";
type Ids = Record<Actor, string>;
const test = base.extend<{ actors: { ids: Ids; tokens: Ids } }>({
  actors: async ({}, use) => {
    const actors = { A: crypto.randomUUID(), B: crypto.randomUUID(), S1: crypto.randomUUID(),
      S2: crypto.randomUUID(), admin: crypto.randomUUID() };
    const tokens = { A: crypto.randomUUID(), B: crypto.randomUUID(), S1: crypto.randomUUID(),
      S2: crypto.randomUUID(), admin: crypto.randomUUID() };
    const ids = Object.values(actors);
    const roles: Record<Actor, Role> = { A: "buyer", B: "buyer", S1: "seller", S2: "seller", admin: "admin" };
    await using connection = await client.connect();
    try {
      await users.insertMany((Object.keys(actors) as Actor[]).map(key => ({
        _id: actors[key], email: actors[key] + "@example.test", role: roles[key],
        session: createHash("sha256").update(tokens[key]).digest("hex"), expires: new Date(Date.now() + 300000),
      })));
      await sellers.insertMany([actors.S1, actors.S2].map(_id => ({ _id, name: "Fixture " + _id })));
      await use({ ids: actors, tokens });
    } finally {
      await sellers.deleteMany({ _id: { $in: [actors.S1, actors.S2] } });
      await users.deleteMany({ _id: { $in: ids } });
    }
  },
});

test("private records and controls stay with the signed-in owner", async ({ page, baseURL, actors }) => {
  const { A, B, S1, S2 } = actors.ids;
  const login = async (actor: Actor) => {
    await page.context().addCookies([{ url: baseURL!, name: "zen", value: actors.tokens[actor] }]);
  };
  const sku = crypto.randomUUID();
  const scene = crypto.randomUUID();
  const order = crypto.randomUUID();
  const revision = crypto.randomUUID();
  const line = { sku, category: "lamp" as const, name: "Lamp", qty: 1, price: 2000, seller: S1, image: "/item-0.webp" };
  const cart = { _id: A, revision, lines: [line] };
  const stock = { _id: sku, available: 4, held: 0 };
  const photo = await sharp("public/desk.webp").resize(100).jpeg().toBuffer();
  await mkdir(".photos", { recursive: true });
  await writeFile(".photos/" + scene, photo, { flag: "wx" });
  try {
    await products.insertOne({ _id: sku, seller: S1, name: line.name, description: "Fixture",
      category: line.category, attributes: { shade: "round", finish: "oak" }, images: [line.image],
      variants: [{ sku, price: line.price }] });
    await inventory.insertOne(stock);
    await carts.insertOne(cart);
    await orders.insertOne({ _id: order, buyer: A, lines: [line], created: new Date(), state: "shipped", total: line.price });
    await scenes.insertOne({ _id: scene, buyer: A, created: new Date(),
      slots: [{ category: "lamp", uncertain: false, attributes: sku, box: [0.1, 0.1, 0.5, 0.5] }] });
    const receipt = "/orders/" + order;
    const studio = "/?scene=" + scene;
    const image = "/photos/" + scene;
    for (const path of ["/cart", "/orders", receipt, "/scenes", "/seller/inventory", "/seller/orders", "/admin"]) {
      const response = await page.request.get(path, { maxRedirects: 0 });
      await page.goto(path);
      await expect(page).toHaveURL(baseURL! + "/");
      expect(await response.text()).not.toContain(sku);
    }
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
    expect((await page.request.get(image)).status()).toBe(404);
    await page.goto(studio);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    if (process.env.ZEN_CATALOGUE_QA === "1")
      expect((await page.request.post("/api/assistant/chat")).status()).toBe(401);

    await login("A");
    for (const path of [receipt, studio, "/cart"]) {
      const response = await page.request.get(path);
      expect(response.status()).toBe(200);
      expect(await response.text()).toContain(sku);
    }
    expect(await (await page.request.get(image)).body()).toEqual(photo);
    await login("B");
    for (const path of [receipt, studio, image, "/cart", "/orders", "/scenes"]) {
      const response = await page.request.get(path);
      if (path === receipt || path === studio) {
        await page.goto(path);
        await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
        expect.soft(response.status(), path === receipt ? "receipt" : "scene").toBe(404);
      } else {
        expect(response.status(), path).toBe(path === image ? 404 : 200);
      }
      const body = await response.text();
      for (const marker of [sku, revision, A]) expect(body).not.toContain(marker);
      if (path === image) expect(body).toBe("");
    }
    for (const quantity of ["2", "0"]) expect(await requote(B, revision, sku, quantity)).toBe(false);
    expect(await carts.findOne({ _id: A })).toEqual(cart);

    for (const path of ["/seller/inventory", "/seller/orders"]) {
      await login("S1");
      expect(await (await page.request.get(path)).text()).toContain(sku);
      await login("S2");
      const response = await page.request.get(path);
      expect(response.status()).toBe(200);
      expect(await response.text()).not.toContain(sku);
    }
    const form = new FormData();
    form.set("sku", sku);
    form.set("available", "4");
    form.set("held", "0");
    form.set("next", "8");
    expect(await changeAvailable(S2, form)).toBe("conflict");
    expect(await inventory.findOne({ _id: sku })).toEqual(stock);
    for (const [user, home] of [["B", "/"], ["S2", "/seller/inventory"]] as const) {
      await login(user);
      await page.goto("/admin");
      await expect(page).toHaveURL(new URL(home, baseURL).href);
    }
    await login("admin");
    await page.goto("/admin?lang=en");
    await expect(page.getByRole("heading", { name: "Marketplace overview" })).toBeVisible();
  } finally {
    await Promise.all([
      unlink(".photos/" + scene), scenes.deleteOne({ _id: scene }), orders.deleteOne({ _id: order }),
      carts.deleteOne({ _id: A }), inventory.deleteOne({ _id: sku }), products.deleteOne({ _id: sku }),
    ]);
  }
});
