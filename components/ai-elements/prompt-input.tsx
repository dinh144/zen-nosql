// Modified by zen under Apache-2.0. Removed file capture, drop and paste handling
// and adapted event types for Base UI. See THIRD_PARTY_NOTICES.md.
"use client";

import { useRef, type ComponentProps, type FormEvent } from "react";
import { CornerDownLeftIcon } from "lucide-react";
import { InputGroup, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { submitsPrompt } from "./prompt-key";
import { cn } from "@/lib/utils";

export interface PromptInputMessage {
  text: string;
}

export type PromptInputProps = Omit<ComponentProps<"form">, "onSubmit"> & {
  onSubmit: (message: PromptInputMessage, event: FormEvent<HTMLFormElement>) => void | Promise<void>;
};

export function PromptInput({ className, children, onSubmit, ...props }: PromptInputProps) {
  return (
    <form {...props} className={cn("w-full", className)} onSubmit={event => {
      event.preventDefault();
      const text = new FormData(event.currentTarget).get("message");
      if (typeof text === "string" && text.trim()) void onSubmit({ text }, event);
    }}>
      <InputGroup className="overflow-hidden">{children}</InputGroup>
    </form>
  );
}

export type PromptInputTextareaProps = ComponentProps<typeof InputGroupTextarea>;

export function PromptInputTextarea({ onKeyDown, onCompositionStart, onCompositionEnd, ...props }: PromptInputTextareaProps) {
  const composing = useRef(false);
  return <InputGroupTextarea {...props} name="message"
    onCompositionStart={event => { composing.current = true; onCompositionStart?.(event); }}
    onCompositionEnd={event => { composing.current = false; onCompositionEnd?.(event); }}
    onKeyDown={event => {
      onKeyDown?.(event);
      if (event.defaultPrevented || !submitsPrompt(event.nativeEvent, composing.current)) return;
      event.preventDefault();
      const form = event.currentTarget.form;
      const submit = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submit && !submit.disabled) form?.requestSubmit(submit);
    }} />;
}

export type PromptInputSubmitProps = ComponentProps<typeof InputGroupButton>;

export function PromptInputSubmit({ children, ...props }: PromptInputSubmitProps) {
  return (
    <InputGroupButton aria-label="Submit" variant="default" size="icon-sm" {...props} type="submit">
      {children ?? <CornerDownLeftIcon className="size-4" />}
    </InputGroupButton>
  );
}
