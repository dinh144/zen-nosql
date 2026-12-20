import { expect, test } from "vitest";
import { changeLabel, cheapestSet, chipLayout } from "../lib/studio-display";
import { totalPrice, type Offer, type SetSlot } from "../lib/match";

const offer = (sku: string, price: number, available = 1): Offer => ({ sku, price, available, qty: 1, score: 1, category: "lamp", seller: "s", image: "i", name: "Lamp" });
const slot = (offers: Offer[]): SetSlot => ({ category: "lamp", box: [0, 0, 1, 1], attributes: "", uncertain: false, offers });

test("distinguishes same-name offers and preserves different names", () => {
  const first = { ...offer("one", 1), evidence: { finish: "oak" } };
  const second = { ...offer("two", 2), evidence: { finish: "black" } };
  expect(changeLabel(first, second)).toEqual(["Lamp · oak · one", "Lamp · black · two"]);
  expect(changeLabel(first, { ...second, name: "Other" })).toEqual(["Lamp", "Other"]);
});

test("finds the cheapest set respecting shared stock and pins", () => {
  const shared = offer("shared", 10);
  const alternative = offer("alternative", 20);
  expect(totalPrice(cheapestSet([slot([shared, alternative]), slot([shared, alternative])], [])!)).toBe(30);
  expect(totalPrice(cheapestSet([slot([shared, alternative]), slot([shared, alternative])], [alternative])!)).toBe(30);
  expect(cheapestSet([slot([shared]), slot([shared])], [])).toBeNull();
});

test.each([[390, 320, 8], [390, 165, 8], [390, 78, 4], [900, 600, 4], [100, 15, 8], ...[288, 295, 260].flatMap((width, index) => [6, 7, 8].map(count => [width, [60, 70, 64][index], count]))])(
  "contains and separates %i by %i detection chips", (width, height, count) => {
    const positions = chipLayout(Array.from({ length: count }, () => [0.4, 0.4, 0.6, 0.6]), width, height);
    expect(positions).toHaveLength(count);
    const tolerance = 1e-9;
    for (const [index, first] of positions.entries()) {
      const chipWidth = first.width;
      const chipHeight = first.height;
      expect(first.x - chipWidth / 2).toBeGreaterThanOrEqual(-tolerance);
      expect(first.x + chipWidth / 2).toBeLessThanOrEqual(width + tolerance);
      expect(first.y - chipHeight / 2).toBeGreaterThanOrEqual(-tolerance);
      expect(first.y + chipHeight / 2).toBeLessThanOrEqual(height + tolerance);
      for (const second of positions.slice(index + 1)) {
        expect(Math.abs(first.x - second.x) >= chipWidth - tolerance || Math.abs(first.y - second.y) >= chipHeight - tolerance).toBe(true);
      }
    }
  },
);
