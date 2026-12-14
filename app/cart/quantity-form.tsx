"use client";

import { useActionState, useEffect, useRef } from "react";

type QuantityResult = { ok: boolean; message: string };
export type QuantityAction = (previous: QuantityResult | null, form: FormData) => Promise<QuantityResult>;

export function QuantityForm({ action, children }: { action: QuantityAction; children: React.ReactNode }) {
  const [result, dispatch, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  const submitted = useRef(false);
  useEffect(() => {
    if (pending || !submitted.current) return;
    submitted.current = false;
    if (document.activeElement === document.body) form.current?.querySelector<HTMLInputElement>('input[name="qty"]')?.focus();
  }, [pending]);

  return (
    <form ref={form} action={dispatch} aria-busy={pending} onSubmit={event => {
      if (pending) event.preventDefault();
      else submitted.current = true;
    }}>
      {children}
      <span className={result?.ok === false ? undefined : "visually-hidden"} role="status" aria-atomic="true">{result?.message}</span>
    </form>
  );
}
