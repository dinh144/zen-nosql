import { available, totalPrice, type Offer } from "./match.ts";
import { features } from "./model.ts";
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
