import { expect, test, vi } from "vitest";
import { correct } from "../app/actions";

const { owner, save, admit, embed, search } = vi.hoisted(() => ({
  owner: vi.fn(),
  save: vi.fn(),
  admit: vi.fn(),
  embed: vi.fn(async () => [1]),
  search: vi.fn(() => ({ toArray: async () => [] })),
}));
vi.mock("../lib/auth", () => ({ current: async () => ({ _id: "buyer" }) }));
vi.mock("../lib/ai-usage", () => ({ aiUsageAllowed: admit }));
vi.mock("../lib/embed", () => ({ adc: async () => "token", embed }));
vi.mock("../lib/db", () => ({
  scenes: { findOne: owner, findOneAndUpdate: save },
  products: {
    aggregate: search,
    find: () => ({ sort: () => ({ limit: () => ({ toArray: async () => [] }) }) }),
  },
  inventory: { find: () => ({ toArray: async () => [] }) },
}));

test("corrections check ownership and admission before saving or embedding", async () => {
  const id = crypto.randomUUID();
  const slot = { category: "lamp" as const, attributes: "orange", box: [0, 0, 1, 1], uncertain: false };
  owner.mockResolvedValue(null);
  expect(await correct(id, [slot])).toBeNull();
  expect(admit).not.toHaveBeenCalled();
  owner.mockResolvedValue({ _id: id });
  admit.mockResolvedValue(false);
  expect(await correct(id, [slot])).toBeNull();
  expect(admit).toHaveBeenCalledWith("buyer", "correction");
  expect(save).not.toHaveBeenCalled();
  expect(embed).not.toHaveBeenCalled();

  admit.mockResolvedValue(true);
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  const results = await Promise.all([correct(id, [slot]), correct(id, [slot])]);
  expect(results.every(Boolean)).toBe(true);
  expect(embed).toHaveBeenCalledTimes(1);
  expect(await correct(id, [slot, { ...slot, attributes: "blue" }])).toBeTruthy();
  expect(embed).toHaveBeenCalledTimes(2);
  expect(search.mock.calls.length).toBeGreaterThanOrEqual(4);
});
