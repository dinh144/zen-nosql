"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState, type ReactNode, type ComponentProps, type FormEvent } from "react";
import { useForm, type FieldValues, type Resolver } from "react-hook-form";
import { productCreateInput, productEditInput, stockEditInput } from "../../lib/forms/commerce";
import { formFields, type FormLocale } from "../../lib/forms/fields";
import { adminComparisonInput, adminWeekInput, sellerInventoryInput, sellerReceiptInput, sellerSkuInput } from "../../lib/forms/queries";

type Validation =
  | { kind: "stock" | "product-create" | "product-edit" | "inventory" | "receipt" | "comparison"; today?: never }
  | { kind: "week"; today: string };
const names = {
  stock: ["sku", "available", "held", "next"],
  "product-create": ["style", "name", "price", "available"],
  "product-edit": ["sku", "name", "price"],
  inventory: ["sku", "page"],
  receipt: ["receipt", "after"],
  comparison: ["category", "label"],
  week: ["end", "exclude"],
} as const;

function schema(validation: Validation, lang: FormLocale) {
  switch (validation.kind) {
    case "stock": return stockEditInput(lang);
    case "product-create": return productCreateInput(lang);
    case "product-edit": return productEditInput(lang);
    case "inventory": return sellerInventoryInput(lang)
      .refine(value => !value.sku || sellerSkuInput(lang).safeParse(value.sku).success, {
        path: ["sku"], message: lang === "vi" ? "Mã sản phẩm không hợp lệ." : "Invalid SKU.",
      });
    case "receipt": return sellerReceiptInput(lang);
    case "comparison": return adminComparisonInput(lang);
    case "week": return adminWeekInput(validation.today, lang);
  }
}

type Props = Omit<ComponentProps<"form">, "onSubmit"> & Validation & { lang: FormLocale; pending?: boolean; feedback?: ReactNode };

export function ValidatedForm({ kind, today, lang, pending, feedback, children, ...props }: Props) {
  // FormData below reads native controls, including Base UI's hidden inputs.
  // Replay the original submit so GET URLs and React Server Actions stay native.
  const resolver = zodResolver(schema({ kind, today } as Validation, lang)) as Resolver<FieldValues>;
  const { reset, trigger, formState: { errors } } = useForm({ resolver });
  const [nativeInvalid, setNativeInvalid] = useState(false);
  const validating = useRef(false);
  const replaying = useRef(false);
  async function validate(event: FormEvent<HTMLFormElement>) {
    if (replaying.current) return;
    event.preventDefault();
    if (pending || validating.current) return;
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    validating.current = true;
    setNativeInvalid(false);
    try {
      reset(formFields(new FormData(form), names[kind]));
      if (await trigger()) {
        // The browser ignores requestSubmit while the original submit event is still firing.
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        replaying.current = true;
        try {
          if (form.isConnected) form.requestSubmit(submitter instanceof HTMLElement && form.contains(submitter) ? submitter : undefined);
        } finally {
          replaying.current = false;
        }
      }
    } finally {
      validating.current = false;
    }
  }
  const error = Object.values(errors).find(field => typeof field?.message === "string")?.message;
  return <form {...props} onSubmit={validate} onInvalid={() => setNativeInvalid(true)}>
    {children}
    {!pending && !nativeInvalid && !error && feedback}
    {typeof error === "string" && <p role="alert" className="role-form-error">{error}</p>}
  </form>;
}
