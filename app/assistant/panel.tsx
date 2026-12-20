"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { PromptInput, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import type { Citation } from "@/lib/assistant/qa-contract";
import { addAssistantLine } from "./actions";
import { categories, validSku } from "@/lib/model";
import CatalogueSignIn from "../catalogue/sign-in";

type Message = { role: "user" | "assistant"; content: string; products?: Citation[] };
type Step = { id: string; tool: string; pipeline: string; state: "running" | "done" | "error" };

export default function AssistantPanel({ buyer }: { buyer: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const lang = search.get("lang") === "en" ? "en" : "vi";
  const theme = search.get("theme") === "dark" ? "dark" : search.get("theme") === "light" ? "light" : "system";
  const preferences = new URLSearchParams({ lang, theme }).toString();
  const t = (vi: string, en: string) => lang === "vi" ? vi : en;
  const [messages, setMessages] = useState<Message[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [question, setQuestion] = useState("");
  const transcript = useRef<HTMLDivElement>(null);
  const followReply = useRef(true);

  useLayoutEffect(() => {
    const region = transcript.current;
    if (region && followReply.current) region.scrollTop = region.scrollHeight;
  }, [messages, steps, pending, notice]);

  async function ask(text: string) {
    if (pending) return;
    followReply.current = true;
    const next: Message[] = [...messages, { role: "user", content: text.trim() }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setQuestion(""); setSteps([]); setNotice(""); setPending(true);
    try {
      const category = pathname === "/catalogue" ? search.get("category") ?? "lamp" : undefined;
      const encodedSku = pathname.match(/^\/products\/([^/]+)$/)?.[1];
      const sku = encodedSku ? decodeURIComponent(encodedSku) : undefined;
      const page = { category: category && categories.some(item => item === category) ? category : undefined, sku: validSku(sku) ? sku : undefined };
      const history = next.map(({ role, content }) => ({ role, content }));
      let body = JSON.stringify({ messages: history, lang, page });
      while (new TextEncoder().encode(body).length > 4096 && history.length > 1) {
        history.shift();
        while (history.length > 1 && history[0].role !== "user") history.shift();
        body = JSON.stringify({ messages: history, lang, page });
      }
      const response = await fetch("/api/assistant/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body,
      });
      if (!response.ok || !response.body) throw new Error("request failed");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completed = false;
      while (true) {
        const chunk = await reader.read();
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        let boundary: RegExpExecArray | null;
        while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
          const frame = buffer.slice(0, boundary.index); buffer = buffer.slice(boundary.index + boundary[0].length);
          const lines = frame.split(/\r?\n/);
          const event = lines.find(line => line.startsWith("event:"))?.slice(6).trim();
          const data = lines.filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
          if (!event || !data) continue;
          const value = JSON.parse(data);
          if (event === "delta") setMessages(current => current.map((message, index) => index === current.length - 1 ? { ...message, content: message.content + value.text } : message));
          if (event === "step") setSteps(current => [...current.filter(step => step.id !== value.id), value]);
          if (event === "products") setMessages(current => current.map((message, index) => {
            if (index !== current.length - 1) return message;
            const products = [...(message.products ?? [])];
            for (const item of value.items as Citation[]) {
              const existing = products.findIndex(product => product._id === item._id);
              if (existing < 0) products.push(item);
              else {
                const variants = [...products[existing].variants];
                for (const variant of item.variants) {
                  const variantIndex = variants.findIndex(previous => previous.sku === variant.sku);
                  if (variantIndex < 0) variants.push(variant);
                  else variants[variantIndex] = variant;
                }
                products[existing] = { ...item, variants };
              }
            }
            return { ...message, products };
          }));
          if (event === "error") throw new Error(value.message);
          if (event === "done") completed = true;
        }
        if (chunk.done) break;
      }
      if (!completed) throw new Error("incomplete stream");
    } catch {
      setMessages(current => current.slice(0, -2));
      setSteps([]);
      setNotice(t("Không thể trả lời lúc này. Vui lòng thử lại.", "Unable to answer right now. Please try again."));
    } finally { setPending(false); }
  }

  return <Sheet>
    <SheetTrigger render={<Button className="m-5 transition-transform" />}>{t("Hỏi zen", "Ask zen")}</SheetTrigger>
    <SheetContent className="w-full sm:max-w-lg data-starting-style:opacity-100 data-ending-style:opacity-100" aria-describedby="assistant-description" closeLabel={t("Đóng", "Close")}>
      <SheetHeader><SheetTitle>{t("Hỏi zen", "Ask zen")}</SheetTitle>
        <SheetDescription id="assistant-description">{t("Tìm sản phẩm phù hợp với bạn.", "Find products that fit your needs.")}</SheetDescription></SheetHeader>
      {!buyer ? <div className="px-4"><p>{t("Đăng nhập bằng tài khoản người mua để hỏi zen.", "Sign in with a buyer account to ask zen.")}</p><CatalogueSignIn lang={lang} theme={theme} assistant /></div> : <>
        <div ref={transcript} className="flex-1 overflow-y-auto px-4 space-y-4" aria-live="polite" tabIndex={0} role="region" aria-label={t("Lịch sử hội thoại", "Conversation history")}
          onScroll={({ currentTarget }) => {
            followReply.current = currentTarget.scrollHeight - currentTarget.clientHeight - currentTarget.scrollTop <= 1;
          }}>
          {messages.map((message, index) => <div key={index} className="space-y-4"><p className="whitespace-pre-wrap break-words"><strong>{message.role === "user" ? t("Bạn", "You") : "zen"}:</strong> {message.content}</p>
          {message.products?.map(product => <article key={product._id} className="rounded-lg border p-3 space-y-2">
            {product.image && <img src={product.image} alt="" className="h-24 w-24 rounded object-cover" />}
            <h3 className="font-semibold">{product.name}</h3><p>{product.seller}</p>
            {product.variants.map(variant => <div key={variant.sku} className="flex flex-wrap items-center gap-2">
              <Link className="underline" href={"/products/" + encodeURIComponent(variant.sku) + "?" + preferences}>{variant.sku}</Link>
              <span>{new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US").format(variant.price)} ₫</span>
              <Button disabled={!variant.available} onClick={async () => {
                try { setNotice(await addAssistantLine(variant.sku) ? t("Đã thêm vào giỏ hàng.", "Added to cart.") : t("Không thể thêm sản phẩm. Vui lòng kiểm tra tồn kho.", "Could not add this item. Check stock and try again.")); }
                catch { setNotice(t("Không thể thêm sản phẩm. Vui lòng thử lại.", "Could not add this item. Please try again.")); }
              }}>{t("Thêm vào giỏ", "Add to cart")}</Button>
            </div>)}
          </article>)}</div>)}
          {steps.map(step => <span key={step.id} className="inline-block rounded-full border px-2 py-1 text-xs">{step.tool} · {step.pipeline} · {step.state === "running" ? t("Đang xử lý", "Running") : step.state === "done" ? t("Hoàn tất", "Done") : t("Lỗi", "Error")}</span>)}
          {pending && <Shimmer>{t("Đang tìm câu trả lời…", "Finding an answer…")}</Shimmer>}
          {notice && <p role="status">{notice}</p>}
        </div>
        <PromptInput className="p-4 [&_[data-slot=input-group]]:!opacity-100" onSubmit={({ text }) => ask(text)}>
          <PromptInputTextarea className="bg-popover text-popover-foreground dark:bg-popover" aria-label={t("Câu hỏi", "Question")} value={question} onChange={event => setQuestion(event.target.value)} maxLength={400} />
          <PromptInputSubmit disabled={pending || !question.trim()} aria-label={t("Gửi câu hỏi", "Send question")} />
        </PromptInput>
      </>}
    </SheetContent>
  </Sheet>;
}
