import { afterEach, expect, test, vi } from "vitest";
import { GET } from "../app/api/orders/feed/route.ts";
import { current } from "../lib/auth.ts";
import { orderFeed } from "../lib/order-feed.ts";

vi.mock("../lib/auth.ts", () => ({ current: vi.fn() }));
vi.mock("../lib/order-feed.ts", () => ({ orderFeed: { subscribe: vi.fn() } }));

const url = "http://localhost/api/orders/feed?seller=another-shop";
const seller = { _id: "shop", role: "seller", email: "shop@example.test" } as const;
const subscribe = vi.mocked(orderFeed.subscribe);
const authenticate = vi.mocked(current);
const decoder = new TextDecoder();

afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
});

test.each([null, { ...seller, role: "buyer" } as const])("rejects a non-seller/non-admin session", async account => {
  authenticate.mockResolvedValue(account);
  expect((await GET(new Request(url))).status).toBe(401);
  expect(subscribe).not.toHaveBeenCalled();
});

test("uses the authenticated shop and unsubscribes on request abort", async () => {
  authenticate.mockResolvedValue(seller);
  const unsubscribe = vi.fn();
  subscribe.mockImplementation((_, send) => {
    send({ type: "status", data: { live: true } });
    return unsubscribe;
  });
  const abort = new AbortController();
  const response = await GET(new Request(url, { signal: abort.signal }));
  expect(response.headers.get("Content-Type")).toBe("text/event-stream; charset=utf-8");
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(subscribe).toHaveBeenCalledExactlyOnceWith("shop", expect.any(Function));
  const reader = response.body!.getReader();
  expect(decoder.decode((await reader.read()).value)).toBe('event: status\ndata: {"live":true}\n\n');
  abort.abort();
  expect((await reader.read()).done).toBe(true);
  expect(unsubscribe).toHaveBeenCalledOnce();
});

test("unsubscribes on body cancel and clears its heartbeat", async () => {
  vi.useFakeTimers();
  authenticate.mockResolvedValue(seller);
  const unsubscribe = vi.fn();
  subscribe.mockReturnValue(unsubscribe);
  const response = await GET(new Request(url));
  await response.body!.cancel();
  await vi.advanceTimersByTimeAsync(25_000);
  expect(authenticate).toHaveBeenCalledOnce();
  expect(unsubscribe).toHaveBeenCalledOnce();
});

test("admin has no shop filter and the heartbeat closes a revoked session", async () => {
  vi.useFakeTimers();
  authenticate.mockResolvedValue({ ...seller, role: "admin" });
  const unsubscribe = vi.fn();
  subscribe.mockReturnValue(unsubscribe);
  const response = await GET(new Request(url));
  expect(subscribe).toHaveBeenCalledExactlyOnceWith(null, expect.any(Function));
  const reader = response.body!.getReader();
  await vi.advanceTimersByTimeAsync(25_000);
  expect(decoder.decode((await reader.read()).value)).toBe(": heartbeat\n\n");
  authenticate.mockResolvedValue(seller);
  await vi.advanceTimersByTimeAsync(25_000);
  expect((await reader.read()).done).toBe(true);
  expect(unsubscribe).toHaveBeenCalledOnce();
});
