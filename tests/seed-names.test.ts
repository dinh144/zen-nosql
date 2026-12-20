import { beforeEach, expect, test, vi } from "vitest";
import { categories, features, labels } from "../lib/model.ts";
import { seedCatalog, shops } from "../lib/seed-catalog.ts";
import { migrate, nameChange } from "../scripts/migrate-seed-names.ts";

const { adc, embedImage, bulkWrite, withTransaction, findProducts, findSellers } = vi.hoisted(() => ({
  adc: vi.fn(), embedImage: vi.fn(), bulkWrite: vi.fn(), withTransaction: vi.fn(), findProducts: vi.fn(), findSellers: vi.fn(),
}));
vi.mock("../lib/db.ts", () => ({
  client: { withSession: (callback: (session: unknown) => unknown) => callback({ withTransaction }) },
  products: { find: findProducts, bulkWrite },
  sellers: { find: findSellers },
  noVectors: { embedding: 0, embedding2: 0 },
}));
vi.mock("../lib/embed.ts", async original => ({ ...await original<typeof import("../lib/embed.ts")>(), adc, embedImage }));

const { catalog } = seedCatalog();

test("seed names are deterministic and distinct on each lowest-price page", () => {
  expect(seedCatalog().catalog).toEqual(catalog);
  for (const category of categories) {
    const page = catalog.filter(p => p.category === category)
      .sort((a, b) => a.variants[0].price - b.variants[0].price).slice(0, 12);
    expect(new Set(page.map(p => p.name)).size).toBe(12);
    expect(new Set(page.map(p => [p.name, p.seller, p.variants[0].price].join("|"))).size).toBe(12);
  }
  expect(catalog[0].name).toBe("Nấm");
});

test("descriptions use the assigned shop, name and actual finish and feature", () => {
  for (const p of catalog) {
    const shop = shops[Number(p.seller.slice(1)) - 1];
    expect(p.description).toBe([...labels[p.category], p.name, "·", shop, "·",
      p.attributes.finish, "·", p.attributes[features[p.category]]].join(" "));
    expect(p.name).not.toMatch(/Mặt Nỉ|Giọt Than|Vệt Lam|Trầm Lam|Giá Nâu|Đốm Hổ Phách/);
  }
  expect(catalog[1060].description).toContain("· Mơ · Vàng bơ Butter yellow · dome");
});

const target = catalog[1060];
const old = {
  ...target, name: "Góc Sáng",
  description: "Đèn bàn Lamp Nam 1060 · Vàng bơ Butter yellow · dome · cho bàn làm việc tại nhà",
};

test("recognizes original, name-only and old fresh-seed records and skips a second run", () => {
  for (const row of [old, { ...old, name: "Nam 1060" },
    { ...old, description: old.description.replace("Nam 1060", old.name) }]) {
    const change = nameChange(row, target, "Mơ");
    expect(change).toMatchObject({ name: target.name, description: target.description,
      filter: { _id: row._id, seller: row.seller, name: row.name, description: row.description,
        variants: row.variants, category: row.category, attributes: row.attributes, "images.0": row.images[0] } });
    expect(nameChange({ ...row, name: change!.name, description: change!.description }, target, "Mơ")).toBeNull();
  }
  expect(catalog.every(p => nameChange(p, p, shops[Number(p.seller.slice(1)) - 1]) === null)).toBe(true);
});

const vector = Array<number>(768).fill(0.1);
beforeEach(() => {
  vi.resetAllMocks();
  findProducts.mockReturnValue({ sort: () => ({ toArray: async () => [old] }) });
  findSellers.mockReturnValue({ toArray: async () => [{ _id: old.seller, name: "Mơ" }] });
  adc.mockResolvedValue("fixture-token");
  embedImage.mockResolvedValue(vector);
  withTransaction.mockImplementation(callback => callback());
  bulkWrite.mockResolvedValue({ matchedCount: 1, modifiedCount: 1 });
});

test("migration dry run reads no vectors and never embeds or writes", async () => {
  await migrate([]);
  expect(findProducts).toHaveBeenCalledWith(expect.anything(), { projection: { embedding: 0, embedding2: 0 } });
  expect(adc).not.toHaveBeenCalled();
  expect(withTransaction).not.toHaveBeenCalled();
});

test("migration guards the image and commits the prepared replacement alongside the new description", async () => {
  const finished = Promise.withResolvers<void>();
  embedImage.mockImplementation(async () => {
    await finished.promise;
    expect(withTransaction).not.toHaveBeenCalled();
    return vector;
  });
  const result = migrate(["--apply"]);
  finished.resolve();
  await result;
  expect(embedImage).toHaveBeenCalledExactlyOnceWith(expect.any(Buffer), "fixture-token", "system:index", "index", target.description);
  expect(bulkWrite).toHaveBeenCalledExactlyOnceWith([{ updateOne: {
    filter: nameChange(old, target, "Mơ")!.filter,
    update: { $set: { name: target.name, description: target.description, embedding2: vector }, $unset: { embedding: "" } },
  } }], { session: { withTransaction } });
});

test("migration makes no product changes if embedding fails", async () => {
  embedImage.mockRejectedValue(Error("Embedding unavailable"));
  await expect(migrate(["--apply"])).rejects.toThrow("Embedding unavailable");
  expect(withTransaction).not.toHaveBeenCalled();
  expect(bulkWrite).not.toHaveBeenCalled();
});

test("a concurrent product edit aborts the migration transaction", async () => {
  bulkWrite.mockResolvedValue({ matchedCount: 0, modifiedCount: 0 });
  await expect(migrate(["--apply"])).rejects.toThrow("Seed data changed during migration");
  expect(withTransaction).toHaveBeenCalledTimes(1);
});

test("skips custom text, seller edits, wrong seed identity and changed product facts", () => {
  for (const patch of [
    { _id: "P01060" }, { _id: "P5000" }, { _id: "X1060" }, { _id: "P1061" },
    { name: "Custom" }, { description: "Custom" }, { seller: "U2" }, { category: "desk" as const },
    { attributes: { ...old.attributes, shade: "cone" } },
    { variants: [{ sku: "G1061", price: 220000 }] }, { variants: [{ sku: "G1060", price: 230000 }] },
  ]) expect(nameChange({ ...old, ...patch }, target, "Mơ")).toBeNull();
  expect(nameChange(old, target, "Other")).toBeNull();
  expect(nameChange(old, target, undefined)).toBeNull();
});
