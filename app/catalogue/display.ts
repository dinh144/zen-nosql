export type Language = "vi" | "en";

export function formatCount(count: number, english: boolean) {
  return count.toLocaleString(english ? "en-GB" : "vi-VN");
}

export function priceFormatter(english: boolean) {
  const numbers = new Intl.NumberFormat(english ? "en-GB" : "vi-VN");
  return (price: number) => numbers.format(price) + "\u00a0₫";
}

export const attributeLabels: Record<string, [string, string]> = {
  finish: ["Màu", "Finish"], shade: ["Chụp đèn", "Shade"], width: ["Chiều rộng", "Width"], fit: ["Kiểu đeo", "Fit"],
  layout: ["Bố cục phím", "Keyboard layout"], grip: ["Kiểu cầm", "Grip"], back: ["Tựa lưng", "Backrest"], depth: ["Chiều sâu", "Depth"],
  tiers: ["Số tầng", "Tiers"], species: ["Loại cây", "Species"], surface: ["Chất liệu bề mặt", "Surface material"],
};

const translated: Record<string, [string, string]> = {
  dome: ["Dạng vòm", "Dome"], cone: ["Dạng nón", "Cone"],
  "over ear": ["Trùm tai", "Over-ear"], "on ear": ["Áp tai", "On-ear"],
  palm: ["Cầm bằng lòng bàn tay", "Palm grip"], claw: ["Cầm kiểu móng vuốt", "Claw grip"],
  mesh: ["Lưng lưới", "Mesh back"], high: ["Lưng cao", "High back"],
  fern: ["Dương xỉ", "Fern"], pothos: ["Trầu bà", "Pothos"],
  felt: ["Nỉ", "Felt"], linen: ["Vải lanh", "Linen"],
};

// Only split known bilingual finishes. Unfamiliar catalogue text stays intact.
const finishes = [
  ["Bạc hà", "Mint"], ["Bạc mờ", "Satin silver"], ["Bạc", "silver"],
  ["Cam", "orange"], ["Cam đất", "Tangerine"], ["Gỗ", "oak"], ["Gỗ sồi", "Oak"],
  ["Gỗ óc chó", "Walnut"], ["Kem ngà", "ivory"], ["Than chì", "Graphite"],
  ["Than", "graphite"], ["Thép trắng", "White steel"], ["Trắng ngà", "Ivory"],
  ["Trắng sữa", "Milk white"], ["Vàng bơ", "Butter yellow"], ["Xanh nhạt", "Sky blue"],
  ["Xanh rêu", "moss"], ["Đen mờ", "Matte black"],
];

export function attribute(lang: Language, key: string, value: string) {
  if (key === "finish") {
    const parts = finishes.find((pair) => pair.join(" ") === value);
    if (!parts) return value;
    return lang === "vi" ? parts[0] : parts[1][0].toUpperCase() + parts[1].slice(1);
  }
  if (key === "tiers") return value + (lang === "vi" ? " tầng" : " tiers");
  return Object.hasOwn(translated, value) ? translated[value][lang === "vi" ? 0 : 1] : value;
}
