"use client";

import { startTransition, useActionState, useEffect, useId, useRef } from "react";
import { useForm } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { zodResolver } from "@hookform/resolvers/zod";
import { cartLineInput } from "@/lib/forms/commerce";

type QuantityResult = { ok: boolean; message: string };
export type QuantityAction = (previous: QuantityResult | null, form: FormData) => Promise<QuantityResult>;

export function QuantityForm({ action, sku, revision, en, quantity, available }: {
  action: QuantityAction; sku: string; revision: string; en: boolean; quantity: number; available: number;
}) {
  const status = useId();
  const { register, handleSubmit, resetField, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(cartLineInput(en ? "en" : "vi")),
    defaultValues: { sku, revision, action: "update", qty: String(quantity) },
  });
  useEffect(() => {
    resetField("qty", { defaultValue: String(quantity) });
  }, [quantity, resetField]);
  const error = "qty" in errors ? errors.qty?.message : undefined;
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
      if (pending) return event.preventDefault();
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      const mode = submitter instanceof HTMLButtonElement && submitter.value === "remove" ? "remove" : "update";
      setValue("action", mode);
      setValue("revision", revision);
      void handleSubmit(values => {
        const payload = new FormData();
        payload.set("action", values.action);
        if (values.action === "update") payload.set("qty", values.qty);
        submitted.current = true;
        startTransition(() => dispatch(payload));
      })(event);
    }}>
      <Input {...register("qty")} type="number" inputMode="numeric" min={1} max={available}
        required defaultValue={quantity} aria-invalid={!!error} aria-describedby={status}
        aria-label={(en ? "Quantity" : "Số lượng") + " · " + sku} />
      <Button variant="zen" type="submit" className="purchase-edit" name="action" value="update">{en ? "Update" : "Cập nhật"}</Button>
      <Button variant="zen" type="submit" className="purchase-edit" name="action" value="remove" formNoValidate>{en ? "Remove" : "Bỏ món"}</Button>
      <span id={status} className={error || result?.ok === false ? undefined : "visually-hidden"} role="status" aria-atomic="true">{error ?? result?.message}</span>
    </form>
  );
}
