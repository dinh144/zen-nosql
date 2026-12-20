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

export function ambiguousSize(request: string) {
  return /\d\s*cm\b/iu.test(request) && /(?:^|[\s,;])(?:or|hoặc|hay)(?=[\s,;]|$)/iu.test(request);
}

// Only explicit, single measurements on the matching catalogue axis are constraints.
// A photo cue, a range or the size of the old item is not a requested dimension.
export function requestedSize(category: Category, request: string, forAddition = false) {
  if (category !== "stand" && category !== "desk") return;
  const normalized = request.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
  if (ambiguousSize(request)) return;
  const subject = category === "stand" ? /\b(?:monitor shelf|shelf|ke man hinh)\b/ : /\b(?:desk|ban(?: lam viec)?)\b/;
  const pattern = category === "stand" ? /^(?:width|rong|chieu rong)\s*:?\s*(\d{1,3})\s*cm$/
    : /^(?:depth|sau|chieu sau)\s*:?\s*(\d{1,3})\s*cm$/;
  const clauses = normalized.split(/[,;.\n]/).map(part => part.trim());
  const measurements = clauses.flatMap((part, i) => {
    const size = part.match(pattern);
    const item = clauses[i - 1]?.replace(/\b(?:den ban|ban phim|desk lamp|desk mat)\b/g, "");
    if (!size || !item || !subject.test(item)) return [];
    if (/\b(?:shelf|ke man hinh)\b/.test(item) && /\b(?:desk|ban)\b/.test(item)) return [];
    if (forAddition) {
      const clause = item.split(/\b(?:and|va)\b/).findLast(part => subject.test(part))!;
      if (!/\b(?:add|them)\b/.test(clause.slice(0, clause.search(subject)))) return [];
    }
    return [Number(size[1]) + " cm"];
  });
  if (measurements.length === 1) return measurements[0];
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
