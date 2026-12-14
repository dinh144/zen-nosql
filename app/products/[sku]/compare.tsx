"use client";

import { useTransition } from "react";
import { PendingLabel } from "../../route-loading";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { productCompareInput } from "@/lib/forms/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function Compare({ sku, peer, path, lang, theme, children }: {
  sku: string; peer: string; path: string; lang: "en" | "vi"; theme: string; children: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { sku, with: peer }, resolver: zodResolver(productCompareInput(lang)),
  });
  return (
    <form action={path} method="get" onSubmit={handleSubmit(data => {
      startTransition(() => router.push(path + "?" + new URLSearchParams({ lang, theme, with: data.with! })));
    })}>
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="theme" value={theme} />
      <label htmlFor="peer">{lang === "vi" ? "Chọn hoặc nhập mã cùng loại" : "Choose or enter a SKU from this category"}</label>
      <Input type="text" id="peer" list="peers" required maxLength={128} defaultValue={peer}
        aria-invalid={!!errors.with} aria-describedby={errors.with && "peer-error"} {...register("with")} />
      <datalist id="peers">{children}</datalist>
      <Button variant="zen" type="submit" className="dir-g-button">{lang === "vi" ? "So sánh" : "Compare"}</Button>
      {pending && <PendingLabel />}
      {errors.with && <span id="peer-error" role="alert">{errors.with.message}</span>}
    </form>
  );
}
