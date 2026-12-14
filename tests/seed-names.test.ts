import { expect, test } from "vitest";
import { categories, features, labels } from "../lib/model.ts";
import { seedCatalog, shops } from "../lib/seed-catalog.ts";
import { estimateUSD, nameChange } from "../scripts/migrate-seed-names.ts";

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
        variants: row.variants, category: row.category, attributes: row.attributes } });
    expect(nameChange({ ...row, name: change!.name, description: change!.description }, target, "Mơ")).toBeNull();
  }
  expect(catalog.every(p => nameChange(p, p, shops[Number(p.seller.slice(1)) - 1]) === null)).toBe(true);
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

test("cost guard deduplicates descriptions, counts UTF-8 bytes and rejects estimates above five cents", () => {
  expect(estimateUSD(new Set(["Đ", "Đ"]))).toBeCloseTo(0.0000003, 10);
  expect(estimateUSD(new Set(catalog.map(p => p.description)))).toBeLessThan(0.05);
  expect(() => estimateUSD(new Set(["x".padEnd(333334, "x")]))).toThrow("exceeds $0.05");
});
