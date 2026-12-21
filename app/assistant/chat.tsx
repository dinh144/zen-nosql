"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUp, ArrowUpRight, Check, CircleAlert, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { PromptInput, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import type { Citation } from "@/lib/assistant/qa-contract";
import { addAssistantLine } from "./actions";
import { categories, validSku } from "@/lib/model";
import CatalogueSignIn from "../catalogue/sign-in";
import { ChatTrigger } from "./placement";
import { formatCount, priceFormatter } from "../catalogue/display";
import styles from "./panel.module.css";

const Answer = dynamic(() => import("./answer"));

function toolLabel(tool: string, translate: (vi: string, en: string) => string) {
  switch (tool) {
    case "search_products": return translate("Tìm sản phẩm", "Search products");
    case "filter_products": return translate("Lọc theo giá", "Filter by price");
    case "cheapest_products": return translate("Tìm giá thấp nhất", "Find the lowest price");
    case "product_details": return translate("Kiểm tra thông tin sản phẩm", "Check product details");
    case "show_products": return translate("Chọn sản phẩm", "Select products");
    default: return translate("Tra cứu sản phẩm", "Check the catalogue");
  }
}

type Message = { role: "user" | "assistant"; content: string; products?: Citation[] };
type Step = { id: string; tool: string; state: "running" | "done" | "error" };

export default function Chat({ buyer, enhanced }: { buyer: boolean; enhanced: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const lang = search.get("lang") === "en" ? "en" : "vi";
  const theme = search.get("theme") === "dark" ? "dark" : search.get("theme") === "light" ? "light" : "system";
  const preferences = new URLSearchParams({ lang, theme }).toString();
  const t = (vi: string, en: string) => lang === "vi" ? vi : en;
  const price = priceFormatter(lang === "en");
  const prompts = [
    { photo: "mouse-ivory-palm", text: t("Chuột nào rẻ nhất và còn hàng?", "Which in-stock mouse costs the least?") },
    { photo: "lamp-tangerine-dome", text: t("Có đèn bàn nào dưới 500.000 ₫?", "Any desk lamps under 500,000 ₫?") },
    { photo: "keyboard-mint-75", text: t("So sánh hai bàn phím giá thấp nhất", "Compare the two cheapest keyboards") },
  ];
  const [messages, setMessages] = useState<Message[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [failedQuestion, setFailedQuestion] = useState("");
  const [question, setQuestion] = useState("");
  const transcript = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const followReply = useRef(true);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const background = document.getElementById("zen-page");
    if (!open || !background) return;
    background.inert = true;
    return () => { background.inert = false; };
  }, [open]);

  useLayoutEffect(() => {
    const region = transcript.current;
    if (region && followReply.current) region.scrollTop = region.scrollHeight;
  }, [messages, steps, pending, notice, failedQuestion]);

  async function ask(text: string) {
    if (pending) return;
    composer.current?.focus();
    setFailedQuestion("");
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
      setQuestion(draft => draft || text);
      setFailedQuestion(text);
    } finally { setPending(false); }
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/seller/")) return null;
  return <Sheet onOpenChange={setOpen}>
    <ChatTrigger><SheetTrigger render={<Button className={`${styles.trigger} transition-transform`} />}><img alt="" src="/brand/companion.svg" width="22" height="22" />{t("Hỏi zen", "Ask zen")}</SheetTrigger></ChatTrigger>
    <SheetContent initialFocus={buyer ? composer : undefined} data-enhanced={enhanced} className={`${styles.sheet} data-starting-style:opacity-100 data-ending-style:opacity-100`} aria-describedby="assistant-description" closeLabel={t("Đóng", "Close")}>
      <SheetHeader className={styles.header}>
        <img alt="" src="/brand/companion.svg" width="44" height="44" />
        <div><SheetTitle render={<h1 />} className={styles.title}>{t("Hỏi zen", "Ask zen")}</SheetTitle>
          <SheetDescription id="assistant-description">{t("So sánh giá và kiểm tra tồn kho.", "Compare prices and check stock.")}</SheetDescription></div>
      </SheetHeader>
      {!buyer ? <div className="p-5"><p>{t("Đăng nhập bằng tài khoản người mua để hỏi zen.", "Sign in with a buyer account to ask zen.")}</p><CatalogueSignIn lang={lang} theme={theme} assistant /></div> : <>
        <div ref={transcript} className={`${styles.history} flex-1 overflow-y-auto px-4 space-y-4`} aria-live="polite" aria-busy={pending} tabIndex={0} role="region" aria-label={t("Lịch sử hội thoại", "Conversation history")}
          onScroll={({ currentTarget }) => {
            followReply.current = currentTarget.scrollHeight - currentTarget.clientHeight - currentTarget.scrollTop <= 1;
          }}>
          {!messages.length && !failedQuestion && <div className={styles.welcome}>
            <h2>{t("Bạn đang tìm gì cho góc làm việc?", "What do you need for your workspace?")}</h2>
            {prompts.map(({ photo, text }) => <Button key={text} variant="ghost" onClick={() => {
              setQuestion(text);
              composer.current?.focus();
            }}>
              <img src={`/portraits/v1/${photo}.webp`} alt="" width="44" height="44" />
              {text}<ArrowUpRight />
            </Button>)}
          </div>}
          {messages.map((message, index) => <div key={index} className="space-y-3" data-role={message.role}>
          {message.role === "user" ? <p className="whitespace-pre-wrap"><strong className="sr-only">{t("Bạn", "You")}:</strong> {message.content}</p> : <>
            <strong className={styles.author}><img src="/brand/companion.svg" width="26" height="26" alt="" />zen</strong>
            {index === messages.length - 1 && steps.map(step => <p key={step.id} className={styles.step} data-state={step.state}>
              {step.state === "running" ? <LoaderCircle className="motion-safe:animate-spin" /> : step.state === "done" ? <Check /> : <CircleAlert />}
              {toolLabel(step.tool, t)}<span className="sr-only"> · {step.state === "running" ? t("Đang xử lý", "Running") : step.state === "done" ? t("Hoàn tất", "Done") : t("Lỗi", "Error")}</span>
            </p>)}
            {message.content && <Answer text={message.content} tableLabel={t("Bảng so sánh", "Comparison table")} columnLabel={t("Tiêu chí", "Criteria")} />}
          </>}
          {message.products?.map(product => <article key={product._id} className={styles.product}>
            {product.image && <img src={product.image} alt="" className="size-14 rounded-md object-cover" />}
            <div><h2 className="font-semibold">{product.name}</h2><p className="text-muted-foreground">{product.seller}</p></div>
            {product.variants.map(variant => <div key={variant.sku} className="flex flex-wrap items-center gap-2">
              <Link className="underline" href={"/products/" + encodeURIComponent(variant.sku) + "?" + preferences}>{variant.sku}</Link>
              <span className="tabular-nums font-semibold">{price(variant.price)}
                {enhanced && variant.available !== null && variant.available > 0 && <span className="block text-xs font-normal text-muted-foreground">
                  {t(`Còn ${formatCount(variant.available, false)}`, `${formatCount(variant.available, true)} in stock`)}
                </span>}
              </span>
              <Button disabled={!variant.available} onClick={async () => {
                try { setNotice(await addAssistantLine(variant.sku) ? t("Đã thêm vào giỏ hàng.", "Added to cart.") : t("Không thể thêm sản phẩm. Vui lòng kiểm tra tồn kho.", "Could not add this item. Check stock and try again.")); }
                catch { setNotice(t("Không thể thêm sản phẩm. Vui lòng thử lại.", "Could not add this item. Please try again.")); }
              }}>{variant.available === null ? t("Chưa rõ tồn kho", "Stock unknown") : variant.available === 0 ? t("Hết hàng", "Out of stock") : t("Thêm vào giỏ", "Add to cart")}</Button>
            </div>)}
          </article>)}</div>)}
          {pending && !messages.at(-1)?.content && !steps.length && <p>{t("Đang tìm câu trả lời…", "Finding an answer…")}</p>}
          {notice && <p className={styles.notice} role="status">{notice}</p>}
          {failedQuestion && <div className={`${styles.notice} ${styles.error}`}>
            <p role="status">{t("Không thể trả lời lúc này.", "Unable to answer right now.")}</p>
            {question === failedQuestion && <Button variant={enhanced ? "default" : "outline"} className="min-h-11" onClick={() => ask(failedQuestion)}>{t("Thử lại", "Try again")}</Button>}
          </div>}
        </div>
        <PromptInput className={styles.composer} onSubmit={({ text }) => ask(text)}>
          <PromptInputTextarea ref={composer} placeholder={t("Nhập câu hỏi của bạn…", "Ask a question…")} aria-label={t("Câu hỏi", "Question")} value={question} onChange={event => setQuestion(event.target.value)} maxLength={400} />
          <PromptInputSubmit disabled={pending || !question.trim()} aria-label={t("Gửi câu hỏi", "Send question")}><ArrowUp /></PromptInputSubmit>
        </PromptInput>
      </>}
    </SheetContent>
  </Sheet>;
}
