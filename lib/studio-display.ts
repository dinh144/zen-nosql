import { available, type Offer, type SetSlot } from "./match";

export function changeLabel(previous: Offer, item: Offer) {
  if (previous.name !== item.name) return [previous.name, item.name];
  const details = (offer: Offer) => [offer.evidence?.finish, offer.evidence?.featureValue || offer.evidence?.feature, offer.sku].filter(Boolean).join(" · ");
  return [`${previous.name} · ${details(previous)}`, `${item.name} · ${details(item)}`];
}

export function cheapestSet(slots: SetSlot[], pins: (Offer | null)[]) {
  const groups = slots.map((slot, index) => (pins[index] ? [pins[index]!] : slot.offers).slice().sort((a, b) => a.price * a.qty - b.price * b.qty));
  if (!groups.length || groups.some(group => !group.length)) return null;
  const minimum = groups.map(group => group[0].price * group[0].qty);
  let best = Infinity;
  let selection: Offer[] | null = null;
  function visit(items: Offer[], cost: number) {
    const index = items.length;
    if (cost + minimum.slice(index).reduce((sum, value) => sum + value, 0) >= best) return;
    if (index === groups.length) { best = cost; selection = items; return; }
    for (const offer of groups[index]) {
      if (available([...items, offer])) visit([...items, offer], cost + offer.price * offer.qty);
    }
  }
  visit([], 0);
  return selection;
}

export function chipLayout(boxes: number[][], width: number, height: number) {
  let gap = 4;
  const fits = (chipWidth: number, chipHeight: number) =>
    Math.floor((width + gap) / (chipWidth + gap)) * Math.floor((height + gap) / (chipHeight + gap)) >= boxes.length;
  const compact = !fits(128, 44);
  const fitsCompact = fits(44, 44);
  if (!fitsCompact) gap = 0;
  const chipWidth = compact ? (fitsCompact ? 44 : Math.min(44, width / boxes.length)) : 128;
  const chipHeight = compact ? Math.min(44, height) : 44;
  const columns = fitsCompact || !compact ? Math.max(1, Math.floor((width + gap) / (chipWidth + gap))) : boxes.length;
  const rows = Math.max(1, Math.floor((height + gap) / (chipHeight + gap)));
  const used = new Set<number>();
  return boxes.map(box => {
    const targetX = (box[0] + box[2]) * width / 2;
    const targetY = (box[1] + box[3]) * height / 2;
    const candidates = Array.from({ length: columns * rows }, (_, index) => ({
      index, x: Math.min(width - chipWidth / 2, chipWidth / 2 + (index % columns) * (chipWidth + gap)),
      y: Math.min(height - chipHeight / 2, chipHeight / 2 + Math.floor(index / columns) * (chipHeight + gap)),
    })).filter(candidate => !used.has(candidate.index));
    candidates.sort((a, b) => (a.x - targetX) ** 2 + (a.y - targetY) ** 2 - (b.x - targetX) ** 2 - (b.y - targetY) ** 2);
    const selected = candidates[0];
    used.add(selected.index);
    return { x: selected.x, y: selected.y, compact, width: chipWidth, height: chipHeight };
  });
}
