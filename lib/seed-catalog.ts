import fixture from "../app/proto/fixture.json" with { type: "json" };
import { categories, features, labels, type Product } from "./model.ts";

export const shops = [
  "Mơ",
  "Bến",
  "Hạ",
  "Mây",
  "Lặng",
  "Hiên",
  "Nam",
  "Mưa",
  "Một",
  "An",
  "Dừa",
  "Nắng",
  "Thư",
  "Xinh",
  "Nâu",
  "Vòm",
  "Gỗ",
  "Sỏi",
  "Lam",
  "Trúc",
];
const finishes = [
  "Kem ngà ivory",
  "Xanh rêu moss",
  "Bạc silver",
  "Than graphite",
  "Gỗ oak",
  "Cam orange",
];
const options = [
  ["dome", "cone"],
  ["60 cm", "80 cm"],
  ["over ear", "on ear"],
  ["75%", "TKL"],
  ["palm", "claw"],
  ["mesh", "high"],
  ["70 cm", "80 cm"],
  ["2", "3"],
  ["fern", "pothos"],
  ["felt", "linen"],
];
const floors = [220, 230, 360, 350, 120, 850, 990, 390, 80, 90];
const offers = fixture.slots.flatMap((s) => s.offers);
// Model names are neutral. The product facts carry the finish and feature.
const series = [
  ["Nắng Xiên", "Mây Lụa", "Góc Sáng", "Ban Mai", "Đom Đóm", "Sao Khuê", "Tia Nắng", "Bình Minh", "Đêm Hè", "Rạng Đông", "Chiều Êm", "Vầng Sáng"],
  ["Gác Nhỏ", "Lưng Đồi", "Mặt Thềm", "Sớm Mai", "Bờ Bến", "Hiên Nhà", "Đỉnh Mây", "Cánh Buồm", "Chân Trời", "Gác Mây", "Bậc Cao", "Tầm Nhìn"],
  ["Vòm Mây", "Tiếng Mưa", "Bên Hiên", "Nhịp Êm", "Thanh Âm", "Hòa Ca", "Sóng Nhạc", "Dư Âm", "Giai Điệu", "Lời Ru", "Tiếng Suối", "Ngân Nga"],
  ["Hạt Mưa", "Nhịp Gõ", "Phím Đàn", "Phím Nắng", "Dấu Nhấn", "Nhịp Điệu", "Chữ Nhỏ", "Nét Bút", "Vần Thơ", "Trang Mới", "Chấm Câu", "Dòng Chữ"],
  ["Giọt Sương", "Lướt Êm", "Gió Nhẹ", "Đường Bay", "Sóng Nhỏ", "Cánh Én", "Làn Gió", "Mũi Tên", "Nhịp Tay", "Lướt Sóng", "Dòng Chảy", "Nét Lướt"],
  ["Tựa Mây", "Lưng Êm", "Hiên Gió", "Dáng Lặng", "Yên Vị", "Nghỉ Trưa", "Bình Yên", "Tựa Lưng", "Thảnh Thơi", "Vững Chãi", "Góc Nghỉ", "Êm Đềm"],
  ["Bàn Thềm", "Hiên Nhà", "Góc Nắng", "Vùng Trời", "Khoảng Mở", "Sân Nhỏ", "Chân Mây", "Bờ Xa", "Chốn Riêng", "Góc Học", "Ban Công", "Khoảng Lặng"],
  ["Bậc Thềm", "Kệ Hiên", "Thềm Sáng", "Giá Sách", "Tầng Mây", "Góc Đọc", "Chồng Sách", "Nếp Nhà", "Gác Xép", "Sườn Đồi", "Thềm Mây", "Ngăn Nhỏ"],
  ["Lá Non", "Mầm Nhỏ", "Vườn Sớm", "Lá Bên Cửa", "Chồi Mới", "Góc Vườn", "Sương Sớm", "Nắng Vườn", "Bóng Lá", "Vườn Mưa", "Tán Nhỏ", "Mùa Xuân"],
  ["Lót Sương", "Mặt Êm", "Thảm Mây", "Nền Dịu", "Bến Đỗ", "Bờ Cát", "Mặt Hồ", "Làn Sóng", "Bãi Nắng", "Sóng Êm", "Nếp Nhỏ", "Nền Mây"],
];

// Keep the original random sequence for stock and historical orders.
export function seedCatalog() {
  let seed = 144;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const catalog = Array.from({ length: 5000 }, (_, i) => product(i, random));
  for (const [c, category] of categories.entries()) {
    const rows = catalog.filter(p => p.category === category)
      .sort((a, b) => a.variants[0].price - b.variants[0].price);
    let next = 0;
    for (const p of rows) {
      // Keep the twelve Studio examples. Cycle through models in browse order.
      if (!p.name) p.name = series[c][next++ % series[c].length];
      const shop = shops[Number(p.seller.slice(1)) - 1];
      p.description = [...labels[category], p.name, "·", shop, "·",
        p.attributes.finish, "·", p.attributes[features[category]]].join(" ");
    }
  }
  return { catalog, random };
}

function product(i: number, random: () => number): Product {
  const example = offers.find((o) => o.id === i);
  const c = example ? i % 4 : i % 10;
  const category = categories[c],
    tier = Math.floor(i / 10);
  const image = example?.id ?? c + 4 * (tier % 3);
  const finish =
    example?.detail.join(" ") ??
    (c < 4
      ? offers.find((o) => o.id === image)!.detail.join(" ")
      : finishes[tier % 6]);
  const feature = options[c][tier % 2];
  const price =
    example?.price ?? (floors[c] + Math.floor(random() * 110) * 10) * 1000;
  const variants = [{ sku: "G" + i, price }];
  if (!example && tier % 5 === 0)
    variants.push({ sku: "G" + i + "-L", price: price + 50000 });
  return {
    _id: "P" + i,
    seller: "U" + (1 + Math.floor(random() ** 2 * 20)),
    name: example?.name ?? "",
    category,
    description: "",
    attributes: { finish, [features[category]]: feature },
    images: [c < 4 ? "/item-" + image + ".webp" : "/category-" + category + ".webp"],
    variants,
  };
}

export function seedInventory(catalog: Product[], random: () => number) {
  return catalog.flatMap((p, i) => p.variants.map(v => ({
    _id: v.sku,
    available: i < 12 ? 100 : Math.floor(random() * 32),
    held: 0,
  })));
}
