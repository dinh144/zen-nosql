"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { categories, labels } from "@/lib/model";
import { BuyerLink } from "@/app/buyer-link";
import { searchImage } from "./image-search-action";

export default function ImageSearch({ locale }: { locale: string }) {
  const [state, action, pending] = useActionState(searchImage, {});
  const [invalid, setInvalid] = useState(false);
  const params = useSearchParams();
  const theme = params.get("theme");
  const query = new URLSearchParams({ lang: locale === "en" ? "en" : "vi", theme: theme === "dark" || theme === "light" ? theme : "system" });
  const vi = locale !== "en";
  const t = (v: string, e: string) => vi ? v : e;
  return <section id="image-search" className="browse-ask dir-g-panel" aria-labelledby="image-search-title">
    <h2 id="image-search-title">{t("Tìm bằng ảnh", "Search by image")}</h2>
    <form action={action} className="grid gap-3" onSubmit={event => {
      const file = new FormData(event.currentTarget).get("image");
      const bad = !(file instanceof File) || !file.size || file.size > 512 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type);
      setInvalid(bad);
      if (bad) event.preventDefault();
    }}>
      <label htmlFor="image-search-file">{t("Ảnh sản phẩm (JPEG, PNG hoặc WebP, tối đa 512 KB)", "Product image (JPEG, PNG or WebP, maximum 512 KB)")}</label>
      <input id="image-search-file" name="image" type="file" accept="image/jpeg,image/png,image/webp" required />
      <label htmlFor="image-search-category">{t("Loại sản phẩm (không bắt buộc)", "Product category (optional)")}</label>
      <select id="image-search-category" name="category" defaultValue="" className="bg-background text-foreground">
        <option value="">{t("Tất cả", "All categories")}</option>
        {categories.map(category => <option key={category} value={category}>{labels[category][vi ? 0 : 1]}</option>)}
      </select>
      <button className="dir-g-button" type="submit" disabled={pending}>{pending ? t("Đang tìm…", "Searching…") : t("Tìm bằng ảnh", "Search by image")}</button>
    </form>
    <div role="status" aria-live="polite">
      {(invalid || state.error) && <p>{invalid || state.error === "invalid" ? t("Ảnh không hợp lệ hoặc vượt quá 512 KB.", "The image is invalid or exceeds 512 KB.") : state.error === "auth" ? t("Vui lòng đăng nhập bằng tài khoản người mua.", "Please sign in as a buyer.") : t("Không thể tìm kiếm lúc này. Vui lòng thử lại.", "Search is unavailable. Please try again.")}</p>}
      {!invalid && state.results && (state.results.length ? <ul>{state.results.map(item => <li key={item.id}>
        <BuyerLink className="underline" href={"/products/" + encodeURIComponent(item.sku) + "?" + query}>{item.name} · {item.sku}</BuyerLink> · {new Intl.NumberFormat(vi ? "vi-VN" : "en-US").format(item.price)} ₫ · {item.availability === "in-stock" ? t("Còn hàng", "In stock") : item.availability === "out-of-stock" ? t("Hết hàng", "Out of stock") : t("Chưa rõ tồn kho", "Stock unknown")}
      </li>)}</ul> : <p>{t("Không tìm thấy sản phẩm.", "No products found.")}</p>)}
    </div>
  </section>;
}
