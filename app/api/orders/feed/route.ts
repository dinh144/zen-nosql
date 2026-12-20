import { current } from "@/lib/auth";
import { orderFeed } from "@/lib/order-feed";

export async function GET(request: Request) {
  const account = await current();
  if (account?.role !== "seller" && account?.role !== "admin") {
    return new Response(null, { status: 401 });
  }

  const seller = account.role === "seller" ? account._id : null;
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let controller: ReadableStreamDefaultController<Uint8Array>;
  let closed = false;
  let checking = false;

  function cleanup() {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    unsubscribe?.();
    request.signal.removeEventListener("abort", end);
  }

  function end() {
    if (closed) return;
    cleanup();
    controller.close();
  }

  function send(message: string) {
    if (closed) return;
    if ((controller.desiredSize ?? 0) <= 0) return end();
    controller.enqueue(encoder.encode(message));
  }

  const body = new ReadableStream<Uint8Array>({
    start(stream) {
      controller = stream;
      if (request.signal.aborted) return end();
      request.signal.addEventListener("abort", end, { once: true });
      unsubscribe = orderFeed.subscribe(seller, event => send(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`));
      heartbeat = setInterval(async () => {
        if (checking) return;
        checking = true;
        try {
          const session = await current();
          if (session?._id !== account._id || session.role !== account.role) return end();
          send(": heartbeat\n\n");
        } catch {
          end();
        } finally {
          checking = false;
        }
      }, 25_000);
    },
    cancel: cleanup,
  }, { highWaterMark: 32 });

  return new Response(body, { headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "private, no-store, no-transform",
    "X-Accel-Buffering": "no",
  } });
}
