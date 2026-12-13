import { categories, type Category } from "./model.ts";

export type SetCommand =
  | { tool: "swap"; slot: number; mode: "cheaper" | "replace" }
  | { tool: "search"; slot: number; query: string }
  | { tool: "set_budget"; budget: number }
  | { tool: "add_category"; category: Category };

const tool = (name: SetCommand["tool"], fields: Record<string, unknown>) => ({
  type: "object",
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
        tool("set_budget", { budget: { type: "integer" } }),
        tool("add_category", { category: { enum: categories } }),
      ] },
    },
  },
};

export function parseSetIntent(raw: unknown, maxBudget: number) {
  if (!raw || typeof raw !== "object" || !("commands" in raw) || Object.keys(raw).length !== 1 ||
      !Array.isArray(raw.commands) || raw.commands.length > 4) return null;
  const commands: SetCommand[] = [];
  const seen = new Set<string>();
  for (const entry of raw.commands) {
    if (!entry || typeof entry !== "object") return null;
    const keys = Object.keys(entry).length;
    const slot = Number.isInteger(entry.slot) && entry.slot >= 1 && entry.slot <= 8;
    const id = slot ? "slot:" + entry.slot : entry.tool;
    if (seen.has(id)) return null;
    seen.add(id);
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
  return commands;
}
