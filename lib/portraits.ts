import { categories, features, type Category, type Product } from "./model.ts";

const finishes: Partial<Record<Category, Record<string, string>>> = {
  lamp: { "Cam đất Tangerine": "tangerine", "Trắng sữa Milk white": "milk-white", "Vàng bơ Butter yellow": "butter-yellow" },
  stand: { "Gỗ sồi Oak": "oak", "Gỗ óc chó Walnut": "walnut", "Thép trắng White steel": "white-steel" },
  headphones: { "Bạc mờ Satin silver": "silver", "Than chì Graphite": "graphite", "Xanh nhạt Sky blue": "sky-blue" },
  keyboard: { "Bạc hà Mint": "mint", "Trắng ngà Ivory": "ivory", "Đen mờ Matte black": "matte-black" },
};

const shapes: Partial<Record<Category, Record<string, string>>> = {
  lamp: { dome: "dome", cone: "cone" },
  stand: { "60 cm": "60-cm", "80 cm": "80-cm" },
  headphones: { "on ear": "on-ear", "over ear": "over-ear" },
  keyboard: { "75%": "75", TKL: "tkl" },
};

const genericFinishes = [
  ["Kem ngà ivory", "ivory"],
  ["Xanh rêu moss", "moss"],
  ["Bạc silver", "silver"],
  ["Than graphite", "graphite"],
  ["Gỗ oak", "oak"],
  ["Cam orange", "orange"],
] as const;

// The seed cycles finishes and features together. Each finish has one
// observed feature in these categories.
const genericFeatures: Partial<Record<Category, readonly [string, string]>> = {
  mouse: ["palm", "claw"],
  chair: ["mesh", "high"],
  desk: ["70 cm", "80 cm"],
  shelf: ["2", "3"],
  plant: ["fern", "pothos"],
  mat: ["felt", "linen"],
};

const legacy: Record<string, number> = {
  tangerine: 0, "butter-yellow": 4, "milk-white": 8,
  walnut: 1, oak: 5, "white-steel": 9,
  silver: 2, graphite: 6, "sky-blue": 10,
  ivory: 3, "matte-black": 7, mint: 11,
};

export function portrait(product: Pick<Product, "category" | "attributes">) {
  const { category, attributes } = product;
  const feature = attributes?.[features[category]];
  const pair = genericFeatures[category];
  if (pair) {
    const finishIndex = genericFinishes.findIndex(([name]) => name === attributes?.finish);
    if (finishIndex < 0 || feature !== pair[finishIndex % 2]) return undefined;
    return `/portraits/v1/${category}-${genericFinishes[finishIndex][1]}-${feature.replaceAll(" ", "-")}.webp`;
  }
  const colors = finishes[category];
  const geometries = shapes[category];
  if (!colors || !geometries || !Object.hasOwn(colors, attributes?.finish) ||
      !Object.hasOwn(geometries, feature)) return undefined;
  const finish = colors[attributes.finish];
  const shape = geometries[feature];
  return finish && shape ? `/portraits/v1/${category}-${finish}-${shape}.webp` : undefined;
}

// Every category, finish and feature combination that has its own image. The image path identifies the style.
export const portraitStyles = categories.flatMap(category => {
  const finishNames = genericFeatures[category] ? genericFinishes.map(([name]) => name) : Object.keys(finishes[category] ?? {});
  const featureNames = genericFeatures[category] ?? Object.keys(shapes[category] ?? {});
  return finishNames.flatMap(finish => featureNames.flatMap(feature => {
    const attributes = { finish, [features[category]]: feature };
    const image = portrait({ category, attributes });
    return image ? [{ image, category, attributes }] : [];
  }));
});

export function seedPortrait(product: Product) {
  const image = portrait(product);
  if (!image) return null;
  const id = Number(product._id.slice(1));
  if (!/^P(?:0|[1-9]\d*)$/.test(product._id) || id >= 5000 ||
      !product.variants.some(variant => variant.sku === "G" + id)) return null;
  const finish = finishes[product.category]?.[product.attributes.finish];
  const previous = genericFeatures[product.category]
    ? `/category-${product.category}.webp`
    : finish && `/item-${legacy[finish]}.webp`;
  return previous ? { image, previous } : null;
}

// Only untouched seeded products can be migrated.
export function portraitUpdate(product: Product) {
  const mapped = seedPortrait(product);
  if (!mapped || product.images.length !== 1 || product.images[0] !== mapped.previous) return null;
  const feature = features[product.category];
  return {
    filter: { _id: product._id, category: product.category, images: product.images, "variants.sku": "G" + product._id.slice(1),
      "attributes.finish": product.attributes.finish, ["attributes." + feature]: product.attributes[feature] },
    update: { $set: { images: [mapped.image] } },
  };
}
