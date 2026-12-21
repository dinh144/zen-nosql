"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { runManage } from "./actions";

const messages = {
  done: ["Đã lưu.", "Saved."],
  invalid: ["Thông tin chưa hợp lệ. Kiểm tra lại rồi thử lại.", "Some details are invalid. Check them and try again."],
  conflict: ["Chưa thực hiện được. Dữ liệu đã thay đổi hoặc không cho phép thao tác này.", "Couldn’t do this. The record changed or doesn’t allow it."],
  duplicate: ["Email này đã được đăng ký.", "This email is already registered."],
  products: ["Người này còn sản phẩm đang bán. Hãy xóa sản phẩm trước.", "This person still has products listed. Delete them first."],
  held: ["Người này còn đơn đang giữ hàng. Hãy hủy hoặc hoàn tất đơn trước.", "This person still has a held order. Cancel or settle it first."],
} as const;

export function ManageForm({ action, id, label, confirm, en, children }: {
  action: string; id?: string; label: string; confirm?: string; en: boolean; children?: ReactNode;
}) {
  const [status, submit, pending] = useActionState(runManage, null);
  return (
    <form action={submit} className="product-form">
      <input type="hidden" name="do" value={action} />
      {id && <input type="hidden" name="id" value={id} />}
      {children}
      {confirm && <label className="product-confirm"><input type="checkbox" required />{confirm}</label>}
      <Button type="submit" variant={confirm ? "destructive" : "default"} disabled={pending}
        className={confirm ? "product-delete" : "shop-action"}>{pending ? (en ? "Working…" : "Đang xử lý…") : label}</Button>
      {!pending && status && <p className={status === "done" ? "shop-feedback" : "role-form-error"}
        role={status === "done" ? "status" : "alert"}>{messages[status][en ? 1 : 0]}</p>}
    </form>
  );
}
