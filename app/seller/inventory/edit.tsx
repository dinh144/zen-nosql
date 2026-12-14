"use client";

import { ValidatedForm } from "../validated-form";
import { Check as AnimatedCheck } from "@/components/animate-ui/icons/check";
import { Check } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionState } from "react";
import type { Stock } from "../../../lib/model";
import { saveStock } from "./actions";

export function Edit({ stock, english }: { stock: Stock; english: boolean }) {
  const [status, submit, pending] = useActionState(saveStock, null);
  const reduceMotion = useReducedMotion();
  const t = (vi: string, en: string) => english ? en : vi;
  const input = "stock-" + stock._id;
  return (
    <ValidatedForm kind="stock" lang={english ? "en" : "vi"} className="shop-edit" action={submit} pending={pending}
      feedback={status && <p className="shop-feedback" role="status">
        {status === "saved" && (reduceMotion ? <Check size={16} aria-hidden="true" /> : <AnimatedCheck size={16} aria-hidden="true" animate />)}
        {status === "saved" ? t("Đã lưu số lượng có thể bán.", "Available stock updated.")
          : status === "invalid" ? t("Nhập số nguyên mới từ 0 trở lên.", "Enter a different whole number of zero or more.")
          : t("Chưa thể lưu. Kiểm tra lại số lượng trước khi thử lại.", "Couldn’t save. Check the latest quantities and try again.")}
      </p>}>
      <input type="hidden" name="sku" value={stock._id} />
      <input type="hidden" name="available" value={stock.available} />
      <input type="hidden" name="held" value={stock.held} />
      <label htmlFor={input}>{t("Có thể bán", "Available")}</label>
      <Input key={stock.available} id={input} name="next" type="number" inputMode="numeric"
        required min={0} max={2147483647 - stock.held} defaultValue={stock.available}
        aria-label={t("Có thể bán", "Available") + " · " + stock._id} />
      <Button type="submit" className="shop-action" disabled={pending}>
        {pending ? t("Đang lưu…", "Saving…") : t("Lưu số lượng", "Save stock")}
      </Button>
    </ValidatedForm>
  );
}
