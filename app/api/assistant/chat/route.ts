import { chatInput, runChat } from "../../../../lib/assistant/agent";
import { qaEnabled } from "../../../../lib/assistant/qa-contract";
import type { ChatEvent } from "../../../../lib/assistant/tools";
import { current } from "../../../../lib/auth";

const bodyLimit = 4096;
const copy = {
  en: { signIn: "Sign in with a buyer account to ask about products.", failed: "The catalogue assistant could not answer. Please try again." },
  vi: { signIn: "Đăng nhập bằng tài khoản người mua để hỏi về sản phẩm.", failed: "Trợ lý danh mục chưa thể trả lời lúc này. Vui lòng thử lại." },
};

export async function POST(request: Request) {
  if (!qaEnabled()) return new Response(null, { status: 404 });
  const locale = /^en(?:[-,;]|$)/i.test(request.headers.get("Accept-Language") ?? "") ? "en" : "vi";
  const buyer = await current("buyer");
  if (buyer?.role !== "buyer") return Response.json({ message: copy[locale].signIn }, { status: 401 });
  if (Number(request.headers.get("content-length")) > bodyLimit) return new Response(null, { status: 413 });
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json")
    return new Response(null, { status: 415 });

  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  let parsed;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > bodyLimit) {
        void reader.cancel().catch(() => {});
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
    parsed = chatInput.safeParse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))));
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    reader.releaseLock();
  }
  if (!parsed.success) return new Response(null, { status: 400 });

  const input = parsed.data;
  const cancelled = new AbortController();
  const signal = AbortSignal.any([request.signal, cancelled.signal, AbortSignal.timeout(40_000)]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const emit = ({ event, data }: ChatEvent) => {
        if (!closed) controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      const close = () => {
        if (closed) return;
        closed = true;
        signal.removeEventListener("abort", fail);
        if (!cancelled.signal.aborted) controller.close();
      };
      const fail = () => {
        if (!request.signal.aborted && !cancelled.signal.aborted)
          emit({ event: "error", data: { message: copy[input.lang].failed } });
        close();
      };
      if (signal.aborted) return fail();
      signal.addEventListener("abort", fail, { once: true });
      void runChat(buyer._id, input, signal, emit).then(() => {
        emit({ event: "done", data: {} });
        close();
      }, fail);
    },
    cancel() { cancelled.abort(); },
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
  } });
}
