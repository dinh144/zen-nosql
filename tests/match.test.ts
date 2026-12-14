import { test, expect } from "vitest";
import { solvePlan, solve, type SetSlot, totalPrice } from "../lib/match";
const groups: SetSlot[] = Array.from({ length: 5 }, (_, i) => ({
  category: "lamp",
  box: [0, 0, 1, 1],
  attributes: "oak",
  uncertain: false,
  offers: Array.from({ length: 8 }, (_, j) => ({
    sku: i + "-" + j,
    price: 80 - j * 10,
    score: 100 - j * (i + 1),
    available: 1,
    category: "lamp",
    seller: "s",
    image: "i",
    name: "n",
    qty: 1,
  })),
}));
test("exact 4096 combinations give the higher value upgrade and preserve pins", () => {
  const four = groups.slice(0, 4);
  expect(solvePlan(four, [], 50)).toMatchObject({ exact: true, combinations: 4096 });
  expect(solvePlan(groups, [], 130)).toMatchObject({ exact: false, combinations: 32768 });
  expect(solvePlan(groups, [four[0].offers[0]], 130)).toMatchObject({ exact: true, combinations: 4096 });
  expect(solve(four, [], 50).map((v) => v.price)).toEqual([10, 10, 10, 20]);
  const pin = four[0].offers[0];
  expect(solve(four, [pin], 110).map((v) => v.price)).toEqual([80, 10, 10, 10]);
  expect(totalPrice(solve(four, [pin], 90))).toBe(110);
});
test("greedy repair and shared stock", () => {
  expect(totalPrice(solve(groups, [], 130))).toBeLessThanOrEqual(130);
  expect(
    solve([groups[0], groups[0]], [], 160)
      .map((v) => v.sku)
      .sort(),
  ).toEqual(["0-0", "0-1"]);
});
