import { categories, labels, type Category } from "./model.ts";

export type SetCommand =
  | { tool: "swap"; slot: number; mode: "cheaper" | "replace" }
  | { tool: "search"; slot: number; query: string }
  | { tool: "finish"; slot: number; finish: number; required: boolean }
  | { tool: "keep"; slot: number }
  | { tool: "set_budget"; budget: number }
  | { tool: "add_category"; category: Category };

const tool = (name: SetCommand["tool"], fields: Record<string, unknown>) => ({
  type: "object" as const,
  additionalProperties: false,
  properties: { tool: { const: name }, ...fields },
  required: ["tool", ...Object.keys(fields)],
});

export const setIntentSchema = {
  type: "object",
  additionalProperties: false,
  required: ["commands"],
  properties: {
    commands: {
      type: "array",
      items: { anyOf: [
        tool("swap", { slot: { type: "integer" }, mode: { enum: ["cheaper", "replace"] } }),
        tool("search", { slot: { type: "integer" }, query: { type: "string" } }),
        tool("finish", { slot: { type: "integer" }, finish: { type: "integer" }, required: { type: "boolean" } }),
        tool("keep", { slot: { type: "integer" } }),
        tool("set_budget", { budget: { type: "integer" } }),
        tool("add_category", { category: { enum: categories } }),
      ] },
    },
  },
} as const;

export type PlanningSlot = { category: Category; pinned: boolean; cue: string; currentFinish?: string; finishes: string[] };
export type DeskTarget = { slot: number; finish: string | null; required: boolean };

// Presentation only. Matching and validation use the original catalogue value.
const finishNames: Record<string, [string, string]> = {
  "Cam đất Tangerine": ["Cam đất", "Tangerine"],
  "Vàng bơ Butter yellow": ["Vàng bơ", "Butter yellow"],
  "Trắng sữa Milk white": ["Trắng sữa", "Milk white"],
  "Gỗ óc chó Walnut": ["Gỗ óc chó", "Walnut"],
  "Gỗ sồi Oak": ["Gỗ sồi", "Oak"],
  "Thép trắng White steel": ["Thép trắng", "White steel"],
  "Bạc mờ Satin silver": ["Bạc mờ", "Satin silver"],
  "Than chì Graphite": ["Than chì", "Graphite"],
  "Xanh nhạt Sky blue": ["Xanh nhạt", "Sky blue"],
  "Trắng ngà Ivory": ["Trắng ngà", "Ivory"],
  "Đen mờ Matte black": ["Đen mờ", "Matte black"],
  "Bạc hà Mint": ["Bạc hà", "Mint"],
  "Kem ngà ivory": ["Kem ngà", "Ivory"],
  "Xanh rêu moss": ["Xanh rêu", "Moss"],
  "Bạc silver": ["Bạc", "Silver"],
  "Than graphite": ["Than", "Graphite"],
  "Gỗ oak": ["Gỗ sồi", "Oak"],
  "Cam orange": ["Cam", "Orange"],
};

export const finishLabel = (value: string, lang: number) => finishNames[value]?.[lang] ?? value;

export function parseSetIntent(raw: unknown, maxBudget: number, slots?: PlanningSlot[]) {
  if (!raw || typeof raw !== "object" || !("commands" in raw) || Object.keys(raw).length !== 1 ||
      !Array.isArray(raw.commands) || raw.commands.length > 5) return null;
  const commands: SetCommand[] = [];
  const seen = new Set<string>();
  for (const entry of raw.commands) {
    if (!entry || typeof entry !== "object") return null;
    const keys = Object.keys(entry).length;
    const slot = Number.isInteger(entry.slot) && entry.slot >= 1 && entry.slot <= 8;
    if (slot && slots && (!slots[entry.slot - 1] || slots[entry.slot - 1].pinned)) return null;
    const id = slot ? "slot:" + entry.slot : entry.tool;
    if (entry.tool !== "add_category") {
      if (seen.has(id)) return null;
      seen.add(id);
    }
    switch (entry.tool) {
      case "swap":
        if (keys !== 3 || !slot || !["cheaper", "replace"].includes(entry.mode)) return null;
        commands.push({ tool: "swap", slot: entry.slot, mode: entry.mode });
        break;
      case "search":
        if (keys !== 3 || !slot || typeof entry.query !== "string" || !entry.query.trim() ||
            entry.query.length > 80 || !/^[\p{L}\p{M} -]+$/u.test(entry.query.trim())) return null;
        commands.push({ tool: "search", slot: entry.slot, query: entry.query.trim() });
        break;
      case "finish":
        if (keys !== 4 || !slot || !Number.isInteger(entry.finish) ||
            !slots?.[entry.slot - 1]?.finishes[entry.finish - 1] || typeof entry.required !== "boolean") return null;
        commands.push({ tool: "finish", slot: entry.slot, finish: entry.finish, required: entry.required });
        break;
      case "keep":
        if (keys !== 2 || !slot) return null;
        commands.push({ tool: "keep", slot: entry.slot });
        break;
      case "set_budget":
        if (keys !== 2 || !Number.isSafeInteger(entry.budget) || entry.budget < 1000000 ||
            entry.budget > maxBudget || entry.budget % 50000) return null;
        commands.push({ tool: "set_budget", budget: entry.budget });
        break;
      case "add_category":
        if (keys !== 2 || !categories.includes(entry.category)) return null;
        commands.push({ tool: "add_category", category: entry.category });
        break;
      default:
        return null;
    }
  }
  if (slots && slots.length + commands.filter(command => command.tool === "add_category").length > 8) return null;
  return commands.filter(command => command.tool !== "set_budget").length > 4 ? null : commands;
}

// Resolve a single, unambiguous colour brief against the actual palette. Leave
// multi-colour, measurement and compound instructions to the full planner.
export function colourBrief(request: string, slots: PlanningSlot[], maxBudget: number) {
  const text = request.normalize("NFC").toLowerCase();
  const ivory = /trắng ngà|kem ngà|\bivory\b/.test(text);
  const black = /(?:^|\s)đen(?=$|[\s.,])|\bblack\b/.test(text);
  if (ivory === black || /(?:thêm|bỏ|rẻ hơn|không|hoặc|ngoại trừ|\b(?:add|cheaper|except|not|or|cm)\b)/.test(text)) return;
  if (/\b(?:silver|blue|white|green|mint|orange|oak|walnut|graphite|yellow)\b|bạc|xanh|vàng|đỏ|gỗ|trắng(?! ngà)/u.test(text) ||
      /(?:\bkeep\b(?![^,;]*\bivory\b)|giữ nguyên(?! món đã ghim)|\d\s*cm\b)/u.test(text)) return;
  const amounts = [...text.matchAll(/(?<![\d.,])(?:(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:triệu|tr\b|million\b)|(\d{1,2}(?:\.\d{3}){2}|\d{7,8}))(?!\d)/gu)];
  if (amounts.length > 1 || (!amounts.length && /\d/.test(text))) return;
  const commands: SetCommand[] = [];
  if (amounts.length) {
    const [raw, millions, dong] = amounts[0];
    const value = millions ? Math.round(Number(millions.replace(",", ".")) * 1e6) : Number(dong.replaceAll(".", ""));
    const budget = value - (/(?:under|dưới)\s*$/.test(text.slice(0, text.indexOf(raw))) ? 50000 : 0);
    if (budget < 1000000 || budget > maxBudget || budget % 50000) return;
    commands.push({ tool: "set_budget", budget });
  }
  const subjects = " " + text.replace(/đèn bàn|bàn phím|kệ màn hình|monitor shelf/gu, name => name.replaceAll(" ", "_"))
    .replace(/[^\p{L}_]+/gu, " ") + " ";
  const named = slots.filter(slot => labels[slot.category].some(label => {
    const name = label.toLowerCase();
    return subjects.includes(" " + name + " ") || subjects.includes(" " + name.replaceAll(" ", "_") + " ");
  }));
  const style = /tông|phối lại|phong cách|\b(?:style|palette|theme)\b/.test(text);
  if (!named.length && !style) return;
  const required = !style && !/ưu tiên|prefer/.test(text);
  for (const [i, slot] of slots.entries()) {
    if (named.length && !named.includes(slot)) continue;
    if (slot.pinned) {
      if (named.length) return;
      continue;
    }
    const match = ivory ? /ivory|trắng ngà|kem ngà/i : /black|đen/i;
    let index = slot.finishes.findIndex(f => match.test(f));
    if (index < 0 && required) return { blocked: { reason: "finish" as const, slot: i + 1 } };
    if (index < 0 && style)
      index = slot.finishes.findIndex(f => (ivory ? /white|silver/i : /graphite|walnut/i).test(f));
    if (index >= 0) commands.push({ tool: "finish", slot: i + 1, finish: index + 1, required });
  }
  if (!commands.some(c => c.tool === "finish")) return;
  return { commands: parseSetIntent({ commands }, maxBudget, slots) };
}
