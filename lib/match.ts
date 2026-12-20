import type { Line, Slot } from "./model.ts";
export type OfferEvidence = {
  finish?: string;
  feature?: string;
  featureValue?: string;
  source?: "hybrid" | "lexical" | "backfill";
  words?: number;
  visual?: number;
  wordsScore?: number;
  visualScore?: number;
};
export type Offer = Line & { available: number; score: number; evidence?: OfferEvidence };
export type SetSlot = Slot & { offers: Offer[]; soldOut?: string[]; finishSoldOut?: boolean };
export const totalPrice = (items: Line[]) =>
  items.reduce((n, o) => n + o.price * o.qty, 0);
export function available(items: Offer[]) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const count = (counts.get(item.sku) ?? 0) + item.qty;
    if (count > item.available) return false;
    counts.set(item.sku, count);
  }
  return true;
}
export function solve(
  slots: SetSlot[],
  pins: (Offer | null)[],
  budget: number,
) {
  return solvePlan(slots, pins, budget).items;
}

export function solvePlan(slots: SetSlot[], pins: (Offer | null)[], budget: number) {
  const groups = slots.map(({ offers }, i) => (pins[i] ? [pins[i]!] : offers));
  const combinations = groups.reduce((n, g) => n * g.length, 1);
  const exact = combinations <= 4096;
  return { combinations, exact, items: select(groups, budget, exact) };
}

function select(groups: Offer[][], budget: number, exact: boolean) {
  if (groups.some((g) => !g.length)) return [];
  if (exact) {
    let best: Offer[] = [],
      score = -Infinity,
      cost = Infinity;
    function visit(items: Offer[], value: number, price: number) {
      if (items.length === groups.length) {
        const fits = price <= budget;
        if (
          (fits && (value > score || (value === score && price < cost))) ||
          (!fits && cost > budget && price < cost)
        ) {
          best = items.slice();
          cost = price;
          score = fits ? value : -Infinity;
        }
        return;
      }
      for (const o of groups[items.length]) {
        items.push(o);
        if (available(items)) visit(items, value + o.score, price + o.price);
        items.pop();
      }
    }
    visit([], 0, 0);
    return best;
  }
  // Reserve locks first. Greedily match, then repair by the least score lost per dong saved.
  const items: Offer[] = [];
  const order = groups
    .map((_, i) => i)
    .sort((i, j) => groups[i].length - groups[j].length);
  for (const i of order) {
    const item = groups[i].find((o) =>
      available([...items.filter(Boolean), o]),
    );
    if (!item) return [];
    items[i] = item;
  }
  while (totalPrice(items) > budget) {
    let loss = Infinity,
      swap: Offer | undefined,
      index = -1;
    items.forEach((old, i) => {
      for (const o of groups[i]) {
        const saving = old.price - o.price;
        const delta = (old.score - o.score) / saving;
        if (
          saving > 0 &&
          delta < loss &&
          available(items.map((v, j) => (i === j ? o : v)))
        ) {
          loss = delta;
          swap = o;
          index = i;
        }
      }
    });
    if (!swap) break;
    items[index] = swap;
  }
  return items;
}
