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
  expect(embed).toHaveBeenCalledWith("lamp orange", "token", "RETRIEVAL_QUERY", "buyer", "correction");
  expect(embed).toHaveBeenCalledTimes(1);
  expect(await correct(id, [slot, { ...slot, attributes: "blue" }])).toBeTruthy();
  expect(embed).toHaveBeenCalledTimes(2);
  expect(search.mock.calls.length).toBeGreaterThanOrEqual(4);
});

test("correction falls back to keywords and keeps saved labels when both searches fail", async () => {
  const id = crypto.randomUUID();
  const slot = { category: "lamp" as const, attributes: "warm white", box: [0, 0, 1, 1], uncertain: false };
  owner.mockResolvedValue({ _id: id });
  admit.mockResolvedValue(true);
  save.mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  search.mockImplementationOnce(() => ({ toArray: async () => { throw Error("Vector index unavailable"); } }))
    .mockImplementationOnce(() => ({ toArray: async () => [] }));
  expect(await correct(id, [slot])).toMatchObject({ scene: { slots: [slot] }, hybrid: false });
  search.mockImplementationOnce(() => ({ toArray: async () => { throw Error("SearchNotEnabled"); } }))
    .mockImplementationOnce(() => ({ toArray: async () => { throw Error("SearchNotEnabled"); } }));
  expect(await correct(id, [slot])).toEqual({ searchUnavailable: true });
  expect(save).toHaveBeenLastCalledWith({ _id: id, buyer: "buyer" }, { $set: { slots: [slot] } }, { returnDocument: "after" });
});

test("removal validates the index, rematches only retained slots and clears the last label without search", async () => {
  const id = crypto.randomUUID();
  const lamp = { category: "lamp" as const, attributes: "orange", box: [0, 0, 1, 1], uncertain: false };
  const dock = { ...lamp, category: "stand" as const, attributes: "phone dock" };
  owner.mockResolvedValue({ _id: id });
  admit.mockResolvedValue(true);
  save.mockClear().mockImplementation(async (filter, update) => ({ ...filter, ...update.$set }));
  embed.mockClear();
  for (const index of [-1, 0.5, 2]) expect(await correct(id, [lamp, dock], index)).toBeNull();
  owner.mockResolvedValueOnce(null);
  expect(await correct(id, [lamp, dock], 1)).toBeNull();
  expect(save).not.toHaveBeenCalled();
  expect(embed).not.toHaveBeenCalled();
  expect(await correct(id, [lamp, dock], 1)).toMatchObject({ scene: { slots: [lamp] }, groups: [{ category: "lamp" }] });
  expect(save).toHaveBeenLastCalledWith({ _id: id, buyer: "buyer", slots: { $size: 2 } },
    { $set: { slots: [lamp] } }, { returnDocument: "after" });
  expect(await correct(id, [lamp], 0)).toMatchObject({ scene: { slots: [] }, groups: [] });
  expect(embed).toHaveBeenCalledTimes(1);
  search.mockImplementationOnce(() => ({ toArray: async () => { throw Error("SearchNotEnabled"); } }))
    .mockImplementationOnce(() => ({ toArray: async () => { throw Error("SearchNotEnabled"); } }));
  expect(await correct(id, [lamp, dock], 1)).toBeNull();
  expect(save).toHaveBeenCalledTimes(2);
});
