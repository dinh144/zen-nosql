import { features, type Category, type Product } from "./model.ts";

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

const legacy: Record<string, number> = {
  tangerine: 0, "butter-yellow": 4, "milk-white": 8,
  walnut: 1, oak: 5, "white-steel": 9,
  silver: 2, graphite: 6, "sky-blue": 10,
  ivory: 3, "matte-black": 7, mint: 11,
};

export function portrait(product: Pick<Product, "category" | "attributes">) {
  const { category, attributes } = product;
  const colors = finishes[category];
  const geometries = shapes[category];
  const feature = attributes?.[features[category]];
  if (!colors || !geometries || !Object.hasOwn(colors, attributes?.finish) ||
      !Object.hasOwn(geometries, feature)) return undefined;
  const finish = colors[attributes.finish];
  const shape = geometries[feature];
  return finish && shape ? `/portraits/v1/${category}-${finish}-${shape}.webp` : undefined;
}

// Only untouched seeded products can be migrated. Keep the reference cutouts.
export function portraitUpdate(product: Product) {
  const image = portrait(product);
  if (!image) return null;
  const id = Number(product._id.slice(1));
  const finish = finishes[product.category]?.[product.attributes.finish];
  if (!finish || !/^P\d+$/.test(product._id) || id < 12 || id >= 5000 ||
      product.images.length !== 1 || product.images[0] !== `/item-${legacy[finish]}.webp`) return null;
  const feature = features[product.category];
  return {
    filter: { _id: product._id, category: product.category, images: product.images,
      "attributes.finish": product.attributes.finish, ["attributes." + feature]: product.attributes[feature] },
    update: { $set: { images: [image] } },
  };
}
