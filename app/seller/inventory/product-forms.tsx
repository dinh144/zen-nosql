"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import type { Variant } from "../../../lib/model";
import { ValidatedForm } from "../validated-form";
import { addProduct, removeProduct, saveProduct } from "./actions";

const priceMax = 2147483647;

export function AddProduct({ query, groups, shops, path = "/seller/inventory" }: {
  shops?: { _id: string; name: string }[];
  path?: string;
  query: { lang: "en" | "vi"; theme: string };
  groups: { label: string; styles: { image: string; label: string }[] }[];
}) {
  const [result, submit, pending] = useActionState(addProduct, null);
  const t = (vi: string, en: string) => query.lang === "en" ? en : vi;
  return (
    <details className="product-add">
      <summary><Plus size={18} aria-hidden="true" />{t("Thêm sản phẩm", "Add product")}</summary>
      <ValidatedForm kind="product-create" lang={query.lang} className="product-form" action={submit} pending={pending}
        feedback={result && <p className="shop-feedback" role="status">
          {result.status === "created" ? <>{t("Đã thêm sản phẩm.", "Product added.")}{" "}
            <Link className="shop-link" href={{ pathname: path, query: { ...query, [shops ? "q" : "sku"]: result.sku } }}>
              {t("Xem ", "View ") + result.sku}</Link></>
            : t("Chưa thêm được sản phẩm. Kiểm tra lại thông tin.", "Couldn’t add the product. Check the details.")}
        </p>}>
        {shops && <label>{t("Cửa hàng", "Shop")}
          <NativeSelect name="seller" required>
            {shops.map((shop) => <NativeSelectOption key={shop._id} value={shop._id}>{shop.name}</NativeSelectOption>)}
          </NativeSelect>
        </label>}
        <label>{t("Mẫu", "Style")}
          <NativeSelect name="style" required>
            {groups.map(({ label, styles }) => <NativeSelectOptGroup key={label} label={label}>
              {styles.map((style) => <NativeSelectOption key={style.image} value={style.image}>
                {label + " · " + style.label}</NativeSelectOption>)}
            </NativeSelectOptGroup>)}
          </NativeSelect>
        </label>
        <label>{t("Tên sản phẩm", "Product name")}<Input name="name" required maxLength={80} /></label>
        <label>{t("Giá (₫)", "Price (₫)")}
          <Input name="price" type="number" inputMode="numeric" required min={1} max={priceMax} /></label>
        <label>{t("Số lượng", "Quantity")}
          <Input name="available" type="number" inputMode="numeric" required min={0} max={priceMax} defaultValue={1} /></label>
        <Button type="submit" className="shop-action" disabled={pending}>
          {pending ? t("Đang thêm…", "Adding…") : t("Thêm vào kho", "Add to inventory")}</Button>
      </ValidatedForm>
    </details>
  );
}

function EditProduct({ sku, price, name, english }: Variant & { name: string; english: boolean }) {
  const [status, submit, pending] = useActionState(saveProduct, null);
  const t = (vi: string, en: string) => english ? en : vi;
  return (
    <ValidatedForm kind="product-edit" lang={english ? "en" : "vi"} className="product-form" action={submit} pending={pending}
      feedback={status && <p className="shop-feedback" role="status">
        {status === "saved" ? t("Đã lưu sản phẩm.", "Product saved.")
          : t("Chưa lưu được. Tải lại trang rồi thử lại.", "Couldn’t save. Reload the page and try again.")}</p>}>
      <input type="hidden" name="sku" value={sku} />
      <label>{t("Tên sản phẩm", "Product name")}<Input key={name} name="name" required maxLength={80} defaultValue={name} /></label>
      <label>{t("Giá (₫)", "Price (₫)") + " · " + sku}
        <Input key={price} name="price" type="number" inputMode="numeric" required min={1} max={priceMax} defaultValue={price} /></label>
      <Button type="submit" className="shop-action" disabled={pending}>
        {pending ? t("Đang lưu…", "Saving…") : t("Lưu sản phẩm", "Save product")}</Button>
    </ValidatedForm>
  );
}

export function ManageProduct({ id, name, variants, english }: { id: string; name: string; variants: Variant[]; english: boolean }) {
  const [status, submit, pending] = useActionState(removeProduct, null);
  const t = (vi: string, en: string) => english ? en : vi;
  return (
    <details className="product-manage">
      <summary>{t("Sửa hoặc xóa sản phẩm", "Edit or delete product")}</summary>
      {variants.map((variant) => <EditProduct key={variant.sku} {...variant} name={name} english={english} />)}
      <form action={submit} className="product-form">
        <input type="hidden" name="id" value={id} />
        <label className="product-confirm"><input type="checkbox" required />
          {t("Xóa hẳn “" + name + "” khỏi cửa hàng", "Permanently delete “" + name + "” from the shop")}</label>
        <Button type="submit" variant="destructive" className="product-delete" disabled={pending}>
          {pending ? t("Đang xóa…", "Deleting…") : t("Xóa sản phẩm", "Delete product")}</Button>
        {!pending && status && status !== "deleted" && <p className="role-form-error" role="alert">
          {status === "held" ? t("Khách đang giữ sản phẩm này. Hãy đợi đơn hoàn tất rồi xóa.", "A customer is holding this product. Delete it after the order is settled.")
            : status === "sample" ? t("Bàn mẫu trong Studio đang dùng sản phẩm này nên không thể xóa.", "The Studio sample uses this product, so it can’t be deleted.")
            : t("Chưa xóa được. Tải lại trang rồi thử lại.", "Couldn’t delete. Reload the page and try again.")}</p>}
      </form>
    </details>
  );
}
