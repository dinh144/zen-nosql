import { expect, test, vi } from "vitest";
import { parseSetIntent, type PlanningSlot } from "../lib/set-intent";
import { planSetEdit } from "../lib/set-intent-provider";

const { findOne, deleteOne, findOneAndUpdate, parseAnthropic, recordIntentHit } = vi.hoisted(() => ({
  findOne: vi.fn(), deleteOne: vi.fn(), findOneAndUpdate: vi.fn(), parseAnthropic: vi.fn(), recordIntentHit: vi.fn(),
}));
vi.mock("../lib/db", () => ({ db: { collection: () => ({ findOne, deleteOne, findOneAndUpdate }) } }));
vi.mock("../lib/anthropic", () => ({ parseAnthropic, sonnet: "fixture" }));
vi.mock("../lib/ai-usage", () => ({ recordIntentHit }));

test("seven slots permit one addition, but two additions cannot enter or hit the intent cache", async () => {
  const slots: PlanningSlot[] = Array.from({ length: 7 }, () => ({ category: "lamp", pinned: true, cue: "", finishes: [] }));
  const add = { tool: "add_category", category: "lamp" };
  const fits = { commands: [add] };
  const overflows = { commands: [add, add] };
  expect(parseSetIntent(fits, 5000000, slots)).toEqual(fits.commands);
  expect(parseSetIntent(overflows, 5000000, slots)).toBeNull();
  expect(parseSetIntent(overflows, 5000000)).toEqual(overflows.commands);

  const expiresAt = new Date(Date.now() + 86400000);
  findOne.mockResolvedValueOnce({ ...overflows, expiresAt }).mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...fits, expiresAt });
  parseAnthropic.mockResolvedValueOnce(overflows).mockResolvedValueOnce(fits);
  findOneAndUpdate.mockResolvedValueOnce(fits);
  const plan = () => planSetEdit("buyer", "Add a lamp", slots, 5000000, { budget: 2000000, total: 1700000 }, "en");

  expect(await plan()).toBeNull();
  expect(deleteOne).toHaveBeenCalledWith({ _id: expect.any(String), expiresAt });
  expect(findOneAndUpdate).not.toHaveBeenCalled();
  expect(recordIntentHit).not.toHaveBeenCalled();

  expect(await plan()).toEqual(fits.commands);
  expect(findOneAndUpdate).toHaveBeenCalledWith({ _id: expect.any(String) },
    { $setOnInsert: { commands: fits.commands, expiresAt: expect.any(Date) } }, expect.any(Object));
  expect(await plan()).toEqual(fits.commands);
  expect(parseAnthropic).toHaveBeenCalledTimes(2);
  expect(recordIntentHit).toHaveBeenCalledExactlyOnceWith("buyer", "fixture");
});
