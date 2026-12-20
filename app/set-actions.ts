"use server";

import { inventory, products, scenes, sellers, noVectors } from "../lib/db";
import { available, solvePlan, totalPrice, type SetSlot, type Offer } from "../lib/match";
import { alternativesFor, requestedSize, swapOffer, type Decision, type Rejection } from "../lib/set-edits";
import { current } from "../lib/auth";
import { planSetEdit } from "../lib/set-intent-provider";
import { example, finishPalettes, productEvidence, retrieve } from "../lib/search";
import { labels } from "../lib/model";
import { applyPreviewInput, inlineSwapInput, revisedBriefInput, textPlanInput } from "../lib/forms/studio";
import { adc } from "../lib/embed";
import { colourBrief, parseSetIntent, type DeskTarget, type PlanningSlot, type SetCommand } from "../lib/set-intent";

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

async function catalogueOffers(skus: string[]) {
  const [rows, stock] = await Promise.all([
    products.find({ "variants.sku": { $in: skus } }, { projection: noVectors }).toArray(),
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
        evidence: productEvidence(product),
      });
    }
  }
  return offers;
}

export async function editSetInline(payload: EditInput) {
  if (process.env.ZEN_INLINE_EDITS !== "1") return null;
  const parsed = inlineSwapInput().safeParse(payload);
  if (!parsed.success) return null;
  const input = parsed.data;

  if (input.sceneId === null) {
    const sample = await example();
    if (input.selected.length !== sample.length ||
        !input.selected.every((sku, i) => sample[i].offers.some((item) => item.sku === sku)) ||
        !input.candidates.every((sku) => sample[input.slot].offers.some((item) => item.sku === sku)))
      return null;
  } else {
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
  if (!next) return null;
  const decision: Decision = { method: "swap", rejections: alternativesFor(next, input.slot, alternatives, input.budget,
    input.mode === "cheaper" ? items[input.slot].price : undefined) };
  return { previous: items, next, decision };
}

type TextEditInput = SetInput & { language?: "vi" | "en"; request: string; sceneId: string | null; candidates: string[][] };

export async function editSetText(payload: TextEditInput, revised?: { targets: DeskTarget[]; budget: number; otherCommands: SetCommand[] }) {
  if (process.env.ZEN_TEXT_EDITS !== "1") return null;
  const locale = payload?.language === "en" ? "en" : "vi";
  const parsed = textPlanInput(locale).safeParse(payload);
  if (!parsed.success) return null;
  const input = parsed.data;
  const maxBudget = input.sceneId ? 12000000 : 5000000;
  const briefInput = revisedBriefInput(maxBudget, locale).optional().safeParse(revised);
  if (!briefInput.success) return null;
  revised = briefInput.data;

  const buyer = await current("buyer");
  if (!buyer) return null;
  const scene = input.sceneId ? await scenes.findOne({ _id: input.sceneId, buyer: buyer._id }) : null;
  if (input.sceneId && !scene) return null;

  const token = adc().catch(() => null);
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
  if (scene && (groups.length < scene.slots.length ||
      scene.slots.some(({ category }, i) => category !== groups[i]?.category))) return null;
  const measurements = (["stand", "desk"] as const).flatMap(category => {
    const measurement = requestedSize(category, input.request);
    if (!measurement) return [];
    const existing = previous.flatMap((item, index) => item.category === category ? [index] : []);
    return [{ category, existing, ...measurement }];
  });
  const sizes = new Map<number, string>();
  const conflict = (index: number) => {
    const item = previous[index];
    const required = sizes.get(index);
    if (item && required && item.evidence?.featureValue !== required)
      return { slot: index + 1, actual: item.evidence?.featureValue, required, pinned: input.pinned[index] };
  };
  const pinnedConflict = () => {
    for (const [index, pinned] of input.pinned.entries()) {
      const sizeConflict = pinned && conflict(index);
      if (sizeConflict) return sizeConflict;
    }
  };
  for (const { existing, required, target } of measurements) {
    if (target === "ambiguous") return null;
    if (target !== "existing") continue;
    if (existing.length > 1) return null;
    if (existing.length === 1) sizes.set(existing[0], required);
  }
  const localConflict = pinnedConflict();
  if (localConflict) return { sizeConflict: localConflict };

  const palettes = await finishPalettes(groups.map(({ category }) => category));
  const planningSlots = groups.map(({ category }, i) => ({
    category, pinned: input.pinned[i], cue: scene?.slots[i]?.attributes ?? "",
    currentFinish: previous[i].evidence?.finish, finishes: palettes.get(category) ?? [],
  }));
  const brief = revised ? undefined : colourBrief(input.request, planningSlots, maxBudget);
  if (brief?.blocked) return { blocked: brief.blocked };
  const commands: SetCommand[] | null = revised
    ? revisedCommands(revised, planningSlots, maxBudget)
    : brief?.commands ?? await planSetEdit(buyer._id, input.request.trim(), planningSlots, maxBudget,
        { budget: input.budget, total: totalPrice(previous) }, input.language ?? "vi");

  const additions = commands?.filter(command => command.tool === "add_category") ?? [];
  for (const { category, existing, required, target } of measurements) {
    if (target === "existing") continue;
    const added = additions.flatMap((command, index) => command.category === category ? [previous.length + index] : []);
    if (target === "addition") {
      if (added.length !== 1) return null;
      sizes.set(added[0], required);
    } else {
      if (added.length || existing.length > 1) return null;
      if (existing.length === 1) sizes.set(existing[0], required);
    }
  }
  if (additions.some(({ category }) => category === "stand" || category === "desk") &&
      [...input.request.matchAll(/\d\s*cm\b/gi)].length > sizes.size) return null;

  const sizeConflict = pinnedConflict();
  if (sizeConflict) return { sizeConflict };
  if (!commands?.length) return null;

  let budget = input.budget;
  const locks = previous.map((item, index) => input.pinned[index] ? item : null);
  const selected = previous.slice();
  const swaps: Extract<(typeof commands)[number], { tool: "swap" }>[] = [];
  const targets: DeskTarget[] = [];
  const searches: { index: number; query: string; finish?: string; required?: boolean }[] = [];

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
        searches.push({ index, query: command.query });
        break;
      }
      case "keep":
      case "finish": {
        const index = command.slot - 1;
        if (!planningSlots[index] || input.pinned[index]) return null;
        const finish = command.tool === "finish" ? planningSlots[index].finishes[command.finish - 1] : null;
        if (command.tool === "finish" && !finish) return null;
        const required = command.tool === "finish" && command.required;
        targets.push({ slot: command.slot, finish: finish ?? null, required });
        if (finish) searches.push({ index, query: finish, finish, required });
        else locks[index] = previous[index];
        break;
      }
      case "add_category": {
        if (groups.length >= 8) return null;
        searches.push({ index: groups.length, query: labels[command.category][0] });
        groups.push({
          category: command.category, attributes: labels[command.category][0],
          box: [0, 0, 1, 1], uncertain: false, offers: [],
        });
        locks.push(null);
        break;
      }
    }
  }

  const otherCommands = commands.filter(command => ["swap", "search", "add_category"].includes(command.tool));
  if (targets.length && !revised) {
    for (const [index, slot] of planningSlots.entries()) {
      if (targets.length + otherCommands.length >= 4) break;
      if (slot.pinned || commands.some(command => "slot" in command && command.slot === index + 1)) continue;
      targets.push({ slot: index + 1, finish: null, required: false });
      locks[index] = previous[index];
    }
  }
  targets.sort((a, b) => a.slot - b.slot);
  const rejections: Rejection[] = [];
  function sized(offers: Offer[], index: number) {
    const required = sizes.get(index);
    if (!required) return offers;
    return offers.filter(item => {
      const actual = item.evidence?.featureValue;
      if (actual === required) return true;
      rejections.push({ slot: index + 1, sku: item.sku, reason: "size", actual, required });
      return false;
    });
  }
  for (const [index, group] of groups.entries()) {
    if (locks[index]) {
      const sizeConflict = conflict(index);
      if (sizeConflict) return { sizeConflict };
    } else if (!searches.some(search => search.index === index)) group.offers = sized(group.offers, index);
  }
  if (searches.length) {
    const matched = await retrieve(searches.map(({ index, query }) => ({ ...groups[index], attributes: query })),
      scene?._id, buyer._id, { sizes: searches.map(({ index }) => sizes.get(index)), finishes: searches.map(({ finish }) => finish), token });
    for (const [i, { index, finish, required }] of searches.entries()) {
      const current = previous[index];
      for (const sku of matched.groups[i].soldOut ?? [])
        rejections.push({ slot: index + 1, sku, reason: "stock" });
      let alternatives = sized(matched.groups[i].offers, index);
      if (current && finish) {
        const keepCurrent = sized([current], index).length > 0;
        alternatives = alternatives.filter(item => item.sku !== current.sku);
        if (keepCurrent) alternatives.unshift(current);
        if (keepCurrent && current.evidence?.finish === finish && current.available > 0) {
          alternatives = alternatives.filter(item => item.sku === current.sku ||
            item.evidence?.finish !== finish || item.price < current.price);
        }
        if (required) {
          for (const item of alternatives) {
            if (item.evidence?.finish !== finish)
              rejections.push({ slot: index + 1, sku: item.sku, reason: "finish" });
          }
          alternatives = alternatives.filter(item => item.evidence?.finish === finish);
        }
        alternatives = alternatives
          .map(item => ({
            ...item,
            score: (item.sku === current.sku ? 100 : Math.min(99, item.score)) +
              (item.evidence?.finish === finish ? groups.length * 100 + 1 : 0),
          }));
      } else if (current) {
        alternatives = alternatives.filter(item => item.sku !== current.sku);
      }
      if (!alternatives.length) return { blocked: {
        reason: required && !matched.groups[i].finishSoldOut && matched.groups[i].offers.length ? "finish" as const : "stock" as const, slot: index + 1,
      } };
      const offers = alternatives.slice(0, 8);
      if (alternatives.length > 8 && sizes.has(index)) {
        const cheapest = alternatives.reduce((best, item) => item.price < best.price ? item : best);
        if (!offers.includes(cheapest)) offers[7] = cheapest;
      }
      groups[index] = { ...groups[index], offers };
    }
  }

  for (const command of swaps) {
    const i = command.slot - 1;
    const replaced = swapOffer(selected, groups[i].offers, i, command.mode === "cheaper", budget);
    if (!replaced) return null;
    selected[i] = replaced[i];
    locks[i] = replaced[i];
  }

  const unchanged = groups.length === previous.length && commands.every(({ tool }) => tool === "swap");
  const plan = unchanged ? null : solvePlan(groups, locks, budget);
  const next = plan?.items ?? selected;
  if (next.length !== groups.length || !available(next))
    return { blocked: { reason: "stock" as const, slot: groups.findIndex(g => !g.offers.length) + 1 } };
  const excess = totalPrice(next) - budget;
  if (excess > 0) return { blocked: { reason: "budget" as const, excess } };
  if (!targets.length && budget === input.budget && next.every(({ sku }, i) => sku === previous[i]?.sku)) return null;
  for (const [i, group] of groups.entries()) {
    const swap = swaps.find(command => command.slot === i + 1);
    if (!locks[i] || swap) rejections.push(...alternativesFor(next, i, group.offers, budget,
      swap?.mode === "cheaper" ? previous[i].price : undefined));
    if (!group.offers.some(({ sku }) => sku === next[i].sku)) {
      group.offers = [next[i], ...group.offers].slice(0, 8);
    }
  }

  const decision: Decision = {
    method: !plan ? "swap" : plan.exact ? "exact" : "heuristic",
    combinations: plan?.combinations,
    rejections: rejections.filter((entry, i) =>
      entry.sku !== next[entry.slot - 1].sku &&
      rejections.findIndex(other => other.slot === entry.slot && other.sku === entry.sku) === i),
  };
  const ids = [...new Set(next.filter((item, i) => item.sku !== previous[i]?.sku).map(item => item.seller))];
  const rows = ids.length ? await sellers.find({ _id: { $in: ids } },
    { projection: { name: 1 }, limit: ids.length, maxTimeMS: 2000 }).toArray() : [];
  const shops = Object.fromEntries(rows.map(row => [row._id, row.name]));
  return { previous, next, groups, budget, targets, planningSlots, otherCommands, shops, decision };
}

function revisedCommands(revised: { targets: DeskTarget[]; budget: number; otherCommands: SetCommand[] }, slots: PlanningSlot[], maxBudget: number): SetCommand[] | null {
  const commands: SetCommand[] = [{ tool: "set_budget", budget: revised.budget }];
  for (const target of revised.targets) {
    const slot = slots[target.slot - 1];
    if (!slot || slot.pinned) return null;
    if (target.finish === null) commands.push({ tool: "keep", slot: target.slot });
    else {
      const finish = slot.finishes.indexOf(target.finish) + 1;
      if (!finish) return null;
      commands.push({ tool: "finish", slot: target.slot, finish, required: target.required });
    }
  }
  return parseSetIntent({ commands: [...commands, ...revised.otherCommands] }, maxBudget, slots);
}

export async function checkTextPreview(payload: SetInput & { sceneId: string | null; next: { sku: string; price: number }[]; limit: number }) {
  if (process.env.ZEN_TEXT_EDITS !== "1") return false;
  const parsed = applyPreviewInput().safeParse(payload);
  if (!parsed.success) return false;
  const input = parsed.data;
  const buyer = await current("buyer");
  if (!buyer || (input.sceneId !== null && !(await scenes.findOne({ _id: input.sceneId, buyer: buyer._id })))) return false;
  const offers = await catalogueOffers(input.next.map(item => item.sku));
  const next = input.next.map(item => offers.get(item.sku));
  return next.every((item, i): item is Offer => !!item && item.price === input.next[i].price) &&
    available(next) && totalPrice(next) <= input.limit;
}
