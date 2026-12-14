export type Language = "vi" | "en";

export const money = (price: number) => price.toLocaleString("vi-VN") + "\u00a0₫";

export const attributeLabels: Record<string, [string, string]> = {
  finish: ["Bề mặt", "Finish"], shade: ["Chụp đèn", "Shade"], width: ["Chiều rộng", "Width"], fit: ["Kiểu đeo", "Fit"],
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

export function attribute(lang: Language, key: string, value: string) {
  if (key === "finish") {
    // The seed stores the Vietnamese name followed by its English translation.
    const parts = value.match(/^(.+?\p{L}) ([a-zA-Z ]+)$/u);
    if (parts && /[^\x00-\x7F]/.test(parts[1])) return parts[lang === "vi" ? 1 : 2];
    return value;
  }
  if (key === "tiers") return value + (lang === "vi" ? " tầng" : " tiers");
  return Object.hasOwn(translated, value) ? translated[value][lang === "vi" ? 0 : 1] : value;
}
