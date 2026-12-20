import { MongoServerError } from "mongodb";
import { expect, test, vi } from "vitest";
import { orders } from "../lib/db.ts";
import { orderFeed } from "../lib/order-feed.ts";

vi.mock("../lib/db.ts", () => ({ orders: { watch: vi.fn() } }));

function cursor() {
  const mock = {
    closed: false,
    resumeToken: undefined as { _data: string } | undefined,
    result: Promise.withResolvers<unknown>(),
    close: vi.fn(async () => { mock.closed = true; }),
    tryNext: vi.fn(async () => {
      const result = mock.result;
      try {
        return await result.promise;
      } finally {
        mock.result = Promise.withResolvers();
      }
    }),
  };
  return mock;
}

test("one watcher projects by shop, resumes after interruption and closes when idle", async () => {
  const first = cursor();
  const resumed = cursor();
  const replacement = cursor();
  const watch = vi.mocked(orders.watch);
  for (const mock of [first, resumed, replacement]) {
    watch.mockReturnValueOnce(mock as unknown as ReturnType<typeof orders.watch>);
  }

  const seller = vi.fn(), other = vi.fn(), admin = vi.fn();
  const stopSeller = orderFeed.subscribe("shop", seller);
  const stopOther = orderFeed.subscribe("elsewhere", other);
  const stopAdmin = orderFeed.subscribe(null, admin);
  try {
    expect(watch).toHaveBeenCalledExactlyOnceWith(expect.any(Array), expect.objectContaining({ fullDocument: "updateLookup" }));
    const token = { _data: "insert-token" };
    first.resumeToken = token;
    const item = { sku: "own", name: "Lamp", qty: 1 };
    const another = { sku: "other", name: "Desk", qty: 2 };
    const document = { _id: "receipt", state: "held", buyer: "buyer-id", stripeSession: "provider-secret", lines: [
      { ...item, seller: "shop", private: "ignored" }, { ...another, seller: "elsewhere" },
    ] };
    first.result.resolve({ operationType: "insert", _id: token, fullDocument: document });
    await vi.waitFor(() => expect(seller.mock.calls).toEqual([
      [{ type: "status", data: { live: false } }],
      [{ type: "status", data: { live: true } }],
      [{ type: "order", data: { _id: "receipt", state: "held", lines: [item] } }],
    ]));
    expect(other.mock.lastCall).toEqual([{ type: "order", data: { _id: "receipt", state: "held", lines: [another] } }]);
    expect(admin.mock.lastCall).toEqual([{ type: "order", data: { _id: "receipt", state: "held", lines: [item, another] } }]);
    seller.mockClear();
    first.result.resolve({ operationType: "insert", _id: token, fullDocument: { ...document, lines: [document.lines[1]] } });
    await vi.waitFor(() => expect(first.tryNext).toHaveBeenCalledTimes(3));
    expect(seller).not.toHaveBeenCalled();

    first.result.reject(new MongoServerError({ code: 11602, message: "interrupted" }));
    await vi.waitFor(() => expect(watch).toHaveBeenCalledTimes(2));
    expect(seller.mock.lastCall).toEqual([{ type: "status", data: { live: false } }]);
    expect(first.close).toHaveBeenCalledOnce();
    expect(watch.mock.lastCall?.[1]).toMatchObject({ resumeAfter: token });
    resumed.result.resolve({ operationType: "update", _id: token, fullDocument: { ...document, state: "paid" } });
    await vi.waitFor(() => expect(seller.mock.lastCall).toEqual([
      { type: "order", data: { _id: "receipt", state: "paid", lines: [item] } },
    ]));

    resumed.result.reject(new MongoServerError({ code: 286, message: "history lost" }));
    await vi.waitFor(() => expect(watch).toHaveBeenCalledTimes(3));
    expect(resumed.close).toHaveBeenCalledOnce();
    expect(watch.mock.lastCall?.[1]).not.toHaveProperty("resumeAfter");
    stopSeller();
    stopOther();
    expect(replacement.close).not.toHaveBeenCalled();
  } finally {
    stopSeller();
    stopOther();
    stopAdmin();
    for (const mock of [first, resumed, replacement]) mock.result.resolve(null);
  }
  await vi.waitFor(() => expect(replacement.close).toHaveBeenCalledOnce());
  expect(watch).toHaveBeenCalledTimes(3);
});

test("an immediate replacement waits for close, not for the abandoned read", async () => {
  const first = cursor();
  const replacement = cursor();
  const closing = Promise.withResolvers<void>();
  first.close.mockImplementationOnce(async () => {
    await closing.promise;
    first.closed = true;
  });
  const watch = vi.mocked(orders.watch).mockReset();
  for (const mock of [first, replacement]) {
    watch.mockReturnValueOnce(mock as unknown as ReturnType<typeof orders.watch>);
  }
  const stopFirst = orderFeed.subscribe("shop", vi.fn());
  const receive = vi.fn();
  let stopReplacement: (() => void) | undefined;
  try {
    const token = { _data: "last-seen" };
    first.resumeToken = token;
    first.result.resolve(null);
    await vi.waitFor(() => expect(first.tryNext).toHaveBeenCalledTimes(2));
    const pending = first.result;

    stopFirst();
    stopReplacement = orderFeed.subscribe("shop", receive);
    await vi.waitFor(() => expect(first.close).toHaveBeenCalledOnce());
    expect(watch).toHaveBeenCalledTimes(1);
    closing.resolve();
    await vi.waitFor(() => expect(replacement.tryNext).toHaveBeenCalledOnce());
    expect(first.result).toBe(pending);
    expect(first.close).toHaveBeenCalledOnce();
    expect(watch).toHaveBeenCalledTimes(2);
    expect(watch.mock.lastCall?.[1]).toMatchObject({ resumeAfter: token });
    replacement.result.resolve(null);
    await vi.waitFor(() => expect(receive.mock.calls).toEqual([
      [{ type: "status", data: { live: false } }],
      [{ type: "status", data: { live: true } }],
    ]));
  } finally {
    stopFirst();
    stopReplacement?.();
    closing.resolve();
    first.result.resolve(null);
    replacement.result.resolve(null);
  }
  await vi.waitFor(() => expect(replacement.close).toHaveBeenCalledOnce());
});
