"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { reserveInput } from "@/lib/forms/commerce";
import { Alert } from "@/components/ui/alert";

export function CheckoutForm({ revision, action, lang, children, className }: {
  revision: string; action: () => Promise<void>; lang: "vi" | "en"; children: React.ReactNode; className: string;
}) {
  const { handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(reserveInput(lang)), values: { revision },
  });
  return (
    <form className={className} action={action} aria-busy={isSubmitting}
      onSubmit={isSubmitting ? event => event.preventDefault() : handleSubmit(() => action())}>
      {children}
      {errors.revision && <Alert>{errors.revision.message}</Alert>}
    </form>
  );
}
