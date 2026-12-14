import { available, totalPrice, type Offer } from "./match.ts";
import { features, type Category } from "./model.ts";
import { portrait } from "./portraits.ts";

export function swapOffer(
  items: Offer[],
  alternatives: Offer[],
  index: number,
  cheaper: boolean,
  budget: number,
): Offer[] | null {
  const current = items[index];
  if (!current) return null;
  const look = (offer: Offer) => portrait({ category: offer.category, attributes: {
    finish: offer.evidence?.finish ?? "",
    [features[offer.category]]: offer.evidence?.featureValue ?? "",
  } }) ?? offer.image;
  const currentLook = look(current);
  const choices = alternatives
    .filter((offer) => offer.category === current.category && offer.sku !== current.sku &&
      (!cheaper || offer.price < current.price))
    .sort((a, b) => cheaper ? a.price - b.price
      : Number(look(a) === currentLook) - Number(look(b) === currentLook) || b.score - a.score || a.price - b.price);
  for (const choice of choices) {
    const next = items.map((item, i) => i === index ? choice : item);
    if (available(next) && totalPrice(next) <= budget) return next;
  }
  return null;
}

export type Rejection = {
  slot: number;
  sku: string;
  reason: "stock" | "budget" | "size" | "finish" | "price" | "alternative";
  excess?: number;
  actual?: string;
  required?: string;
};

export type Decision = {
  method: "exact" | "heuristic" | "swap";
  combinations?: number;
  rejections: Rejection[];
};

// Only explicit, single measurements on the matching catalogue axis are constraints.
// A photo cue, a range or the size of the old item is not a requested dimension.
export function requestedSize(category: Category, request: string) {
  const axis = features[category];
  if (axis !== "width" && axis !== "depth") return;
  const pattern = axis === "width" ? /^(?:width|rộng|chiều rộng)\s*:?\s*(\d{1,3})\s*cm$/iu
    : /^(?:depth|sâu|chiều sâu)\s*:?\s*(\d{1,3})\s*cm$/iu;
  const measurements = request.split(/[,;.\n]/).map(part => part.trim().match(pattern)?.[1]).filter(Boolean);
  if (measurements.length === 1) return Number(measurements[0]) + " cm";
}

// A one-item substitution explains why a candidate does not fit this proposal.
// It does not imply the SKU could never fit a different combination.
export function alternativesFor(items: Offer[], index: number, offers: Offer[], budget: number, cheaperThan?: number) {
  const seen = new Set([items[index].sku]);
  const rejected: Rejection[] = [];
  for (const offer of offers) {
    if (offer.category !== items[index].category || seen.has(offer.sku)) continue;
    seen.add(offer.sku);
    const trial = items.map((item, i) => i === index ? offer : item);
    const excess = totalPrice(trial) - budget;
    const candidate = { slot: index + 1, sku: offer.sku };
    if (!available(trial)) rejected.push({ ...candidate, reason: "stock" });
    else if (excess > 0) rejected.push({ ...candidate, reason: "budget", excess });
    else if (cheaperThan !== undefined && offer.price >= cheaperThan) rejected.push({ ...candidate, reason: "price" });
    else rejected.push({ ...candidate, reason: "alternative" });
  }
  return rejected;
}
