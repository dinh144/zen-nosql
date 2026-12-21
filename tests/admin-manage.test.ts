import { afterAll, expect, test } from "vitest";
import { listOrders, listProducts, listShops, listUsers, manage, productOwner } from "../lib/admin-manage.ts";
import { reserve } from "../lib/checkout.ts";
import { carts, client, inventory, orders, products, sellers, users } from "../lib/db.ts";

afterAll(() => client.close());
const run = (fields: Record<string, string>) => manage(form(fields));
function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

test("an admin manages accounts and shops but never another admin", async () => {
  const email = "manage-" + crypto.randomUUID() + "@example.test";
  const create = { do: "create-user", email, password: "p".repeat(10), role: "buyer" };
  try {
    expect(await run({ ...create, password: "short" })).toBe("invalid");
    expect(await run({ ...create, role: "admin" })).toBe("invalid");
    expect(await run(create)).toBe("done");
    expect(await run(create)).toBe("duplicate");
    const { rows, total } = await listUsers(email, 0);
    expect(total).toBe(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["_id", "email", "role"]);
    const id = rows[0]._id;
    await users.updateOne({ _id: id }, { $set: { session: crypto.randomUUID(), expires: new Date(Date.now() + 60000) } });
    expect(await run({ do: "set-role", id, role: "admin" })).toBe("invalid");
    expect(await run({ do: "set-role", id, role: "seller" })).toBe("done");
    expect(await users.findOne({ _id: id })).not.toHaveProperty("session");
    expect(await run({ do: "rename-shop", id, name: " " })).toBe("invalid");
    expect(await run({ do: "rename-shop", id, name: "Tiệm " + id })).toBe("done");
    expect((await listShops("Tiệm " + id, 0)).rows).toEqual([{ _id: id, name: "Tiệm " + id }]);
    await products.insertOne({ _id: id, seller: id, name: "Test", category: "lamp", description: "Fixture",
      images: ["/item-0.webp"], attributes: { shade: "dome", finish: "oak" }, variants: [{ sku: id, price: 2000 }] });
    expect(await productOwner(form({ sku: id }))).toBe(id);
    expect((await listProducts(id, 0)).total).toBe(1);
    expect(await run({ do: "set-role", id, role: "buyer" })).toBe("products");
    expect(await run({ do: "delete-user", id })).toBe("products");
    await products.deleteOne({ _id: id });
    expect(await run({ do: "delete-user", id })).toBe("done");
    expect(await sellers.countDocuments({ _id: id })).toBe(0);
    expect(await users.countDocuments({ _id: id })).toBe(0);
    for (const action of ["end-session", "delete-user"]) expect(await run({ do: action, id: "U0" })).toBe("conflict");
    expect(await run({ do: "set-role", id: "U0", role: "buyer" })).toBe("conflict");
    expect((await users.findOne({ _id: "U0" }))?.role).toBe("admin");
    expect(await run({ do: "unknown", id: "U0" })).toBe("invalid");
  } finally {
    const id = (await users.findOne({ email }))?._id;
    if (id) { await products.deleteMany({ seller: id }); await sellers.deleteOne({ _id: id }); await users.deleteOne({ _id: id }); }
  }
});

test("a held order can be paid in cash and shipped, or cancelled with its stock returned", async () => {
  const code = crypto.randomUUID(), buyer = crypto.randomUUID();
  const line = { sku: code, price: 2000, qty: 1, name: "Test", category: "lamp" as const, seller: "U1", image: "/item-0.webp" };
  async function place() {
    const revision = crypto.randomUUID();
    await carts.insertOne({ _id: buyer, revision, lines: [line] });
    return (await reserve(buyer, revision))._id;
  }
  try {
    await products.insertOne({ _id: code, seller: "U1", name: "Test", category: "lamp", description: "Fixture",
      images: ["/item-0.webp"], attributes: { shade: "dome", finish: "oak" }, variants: [{ sku: code, price: 2000 }] });
    await inventory.insertOne({ _id: code, available: 3, held: 0 });
    const paid = await place();
    expect((await listOrders("#" + paid.slice(0, 8), 0, "held")).total).toBe(1);
    expect(await run({ do: "ship-order", id: paid })).toBe("conflict");
    expect(await run({ do: "pay-order", id: paid })).toBe("done");
    expect(await run({ do: "pay-order", id: paid })).toBe("conflict");
    expect(await run({ do: "ship-order", id: paid })).toBe("done");
    expect(await inventory.findOne({ _id: code })).toEqual({ _id: code, available: 2, held: 0 });
    const cancelled = await place();
    expect(await run({ do: "cancel-order", id: cancelled })).toBe("done");
    expect(await inventory.findOne({ _id: code })).toEqual({ _id: code, available: 2, held: 0 });
    const stripe = await place();
    await orders.updateOne({ _id: stripe }, { $set: { stripeStarted: true } });
    expect(await run({ do: "pay-order", id: stripe })).toBe("conflict");
    expect(await run({ do: "cancel-order", id: stripe })).toBe("conflict");
    expect((await orders.findOne({ _id: stripe }))?.state).toBe("held");
  } finally {
    await orders.deleteMany({ buyer }); await carts.deleteOne({ _id: buyer });
    await products.deleteOne({ _id: code }); await inventory.deleteOne({ _id: code });
  }
});
