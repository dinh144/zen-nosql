"use server";

import { inventory, products, scenes } from "../lib/db";
import { available, solve, totalPrice, type SetSlot, type Offer } from "../lib/match";
import { swapOffer } from "../lib/set-edits";
import { current } from "../lib/auth";
import { aiUsageAllowed } from "../lib/ai-usage";
import { planSetEdit } from "../lib/set-intent-provider";
import { example, retrieve } from "../lib/search";
import { labels } from "../lib/model";

type SetInput = {
  budget: number;
  selected: string[];
  pinned: boolean[];
};

type EditInput = SetInput & {
  sceneId: string | null;
  candidates: string[];
  slot: number;
  mode: "cheaper" | "replace";
};

function skus(value: unknown, max: number): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= max &&
    value.every((sku) => typeof sku === "string" && sku.length > 0 && sku.length <= 80);
}

async function catalogueOffers(skus: string[]) {
  const [rows, stock] = await Promise.all([
    products.find({ "variants.sku": { $in: skus } }, { projection: { embedding: 0 } }).toArray(),
    inventory.find({ _id: { $in: skus } }).toArray(),
  ]);
  const counts = new Map(stock.map(({ _id, available }) => [_id, available]));
  const offers = new Map<string, Offer>();
  for (const product of rows) {
    for (const variant of product.variants) {
      if (!counts.has(variant.sku)) continue;
      offers.set(variant.sku, {
        ...variant,
        qty: 1,
        name: product.name,
        seller: product.seller,
        category: product.category,
        image: product.images[0],
        available: counts.get(variant.sku)!,
        score: 0,
      });
    }
  }
  return offers;
}

function validSet(input: SetInput, maxBudget: number) {
  return input && Number.isSafeInteger(input.budget) && input.budget >= 1000000 &&
    input.budget <= maxBudget && input.budget % 50000 === 0 && skus(input.selected, 8) &&
    Array.isArray(input.pinned) && input.pinned.length === input.selected.length &&
    input.pinned.every((value) => typeof value === "boolean");
}

export async function editSetInline(input: EditInput) {
  if (process.env.ZEN_INLINE_EDITS !== "1" || !validSet(input, input?.sceneId ? 12000000 : 5000000) ||
      !skus(input.candidates, 8) || !Number.isInteger(input.slot) || input.slot < 0 ||
      input.slot >= input.selected.length || input.pinned[input.slot] ||
      (input.mode !== "cheaper" && input.mode !== "replace")) return null;

  if (input.sceneId === null) {
    const sample = await example();
    if (input.selected.length !== sample.length ||
        !input.selected.every((sku, i) => sample[i].offers.some((item) => item.sku === sku)) ||
        !input.candidates.every((sku) => sample[input.slot].offers.some((item) => item.sku === sku)))
      return null;
  } else {
    if (typeof input.sceneId !== "string" || !/^[a-f0-9-]{36}$/.test(input.sceneId)) return null;
    const buyer = await current("buyer");
    if (!buyer || !(await scenes.findOne({ _id: input.sceneId, buyer: buyer._id }, { projection: { _id: 1 } })))
      return null;
  }

  const evidence = await catalogueOffers([...input.selected, ...input.candidates]);
  const items = input.selected.map((sku) => evidence.get(sku));
  if (!items.every((offer) => offer !== undefined)) return null;
  const alternatives = input.candidates.flatMap((sku, index) => {
    const offer = evidence.get(sku);
    return offer ? [{ ...offer, score: -index }] : [];
  });
  const next = swapOffer(items, alternatives, input.slot, input.mode === "cheaper", input.budget);
  return next ? { previous: items, next } : null;
}

type TextEditInput = SetInput & { request: string; sceneId: string | null; candidates: string[][] };

export async function editSetText(input: TextEditInput) {
  const maxBudget = input?.sceneId ? 12000000 : 5000000;
  if (process.env.ZEN_TEXT_EDITS !== "1" || !validSet(input, maxBudget) ||
      typeof input.request !== "string" || !input.request.trim() || input.request.length > 300 ||
      (input.sceneId !== null && (typeof input.sceneId !== "string" || !/^[a-f0-9-]{36}$/.test(input.sceneId))) ||
      !Array.isArray(input.candidates) || input.candidates.length !== input.selected.length ||
      !input.candidates.every((group) => skus(group, 8))) return null;

  const buyer = await current("buyer");
  if (!buyer) return null;
  const scene = input.sceneId ? await scenes.findOne({ _id: input.sceneId, buyer: buyer._id }) : null;
  if (input.sceneId && !scene) return null;
  if (!(await aiUsageAllowed(buyer._id, "set-edit"))) return null;

  const evidence = await catalogueOffers([...input.selected, ...input.candidates.flat()]);
  const previous = input.selected.map((sku) => evidence.get(sku));
  if (!previous.every((offer) => offer !== undefined)) return null;
  const groups: SetSlot[] = previous.map((item, index) => ({
    box: scene?.slots[index]?.box ?? [0, 0, 1, 1],
    uncertain: false,
    attributes: labels[item.category][0],
    category: item.category,
    offers: input.candidates[index].flatMap((sku, rank) => {
      const offer = evidence.get(sku);
      return offer?.category === item.category ? [{ ...offer, score: 100 - rank }] : [];
    }),
  }));
  if (scene?.slots.some(({ category }, i) => category !== groups[i]?.category)) return null;
  const commands = await planSetEdit(buyer._id, input.request.trim(),
    groups.map(({ category }, i) => ({ category, pinned: input.pinned[i] })), maxBudget);
  if (!commands?.length) return null;

  let budget = input.budget;
  const locks = previous.map((item, index) => input.pinned[index] ? item : null);
  const selected = previous.slice();
  const swaps: Extract<(typeof commands)[number], { tool: "swap" }>[] = [];

  for (const command of commands) {
    switch (command.tool) {
      case "set_budget":
        budget = command.budget;
        break;
      case "swap":
        if (command.slot > previous.length || locks[command.slot - 1]) return null;
        swaps.push(command);
        break;
      case "search": {
        const index = command.slot - 1;
        if (index >= previous.length || locks[index]) return null;
        const { groups: matches } = await retrieve([{ ...groups[index], attributes: command.query }]);
        const alternatives = matches[0].offers.filter(({ sku }) => sku !== selected[index].sku);
        if (!alternatives.length) return null;
        groups[index] = { ...groups[index], offers: alternatives };
        break;
      }
      case "add_category": {
        if (groups.length >= 8 || groups.some(({ category }) => category === command.category)) return null;
        const { groups: matches } = await retrieve([{
          category: command.category, attributes: labels[command.category][0],
          box: [0, 0, 1, 1], uncertain: false,
        }]);
        groups.push(matches[0]);
        locks.push(null);
        break;
      }
    }
  }

  for (const command of swaps) {
    const i = command.slot - 1;
    const replaced = swapOffer(selected, groups[i].offers, i, command.mode === "cheaper", Infinity);
    if (!replaced) return null;
    selected[i] = replaced[i];
    locks[i] = replaced[i];
  }

  const unchanged = groups.length === previous.length && commands.every(({ tool }) => tool === "swap");
  const next = unchanged ? selected : solve(groups, locks, budget);
  if (next.length !== groups.length || !available(next) || totalPrice(next) > budget ||
      (budget === input.budget && next.every(({ sku }, i) => sku === previous[i]?.sku))) return null;
  for (const [i, group] of groups.entries()) {
    if (!group.offers.some(({ sku }) => sku === next[i].sku)) {
      group.offers = [next[i], ...group.offers].slice(0, 8);
    }
  }

  return { previous, next, groups, budget };
}
