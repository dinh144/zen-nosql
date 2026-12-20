"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ImagePlus, Search } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { categories, labels } from "@/lib/model";
import { BuyerLink } from "@/app/buyer-link";
import { searchImage } from "./image-search-action";
import { priceFormatter } from "./display";
import "./image-search.css";

export default function ImageSearch({ locale }: { locale: string }) {
  const [state, action, pending] = useActionState(searchImage, {});
  const [invalid, setInvalid] = useState(false);
  const [filename, setFilename] = useState("");
  const params = useSearchParams();
  const theme = params.get("theme");
  const query = new URLSearchParams({ lang: locale === "en" ? "en" : "vi", theme: theme === "dark" || theme === "light" ? theme : "system" });
  const vi = locale !== "en";
  const t = (v: string, e: string) => vi ? v : e;
  const money = priceFormatter(!vi);
  const error = invalid ? "invalid" : filename ? undefined : state.error;
  const options = [{ value: "", label: t("Tất cả", "All categories") },
    ...categories.map(value => ({ value, label: labels[value][vi ? 0 : 1] }))];
  return <section id="image-search" className="browse-ask dir-g-panel" aria-labelledby="image-search-title">
    <h2 id="image-search-title">{t("Tìm bằng ảnh", "Search by image")}</h2>
    <form action={action} noValidate onReset={() => setFilename("")} onSubmit={event => {
      const file = new FormData(event.currentTarget).get("image");
      const bad = !(file instanceof File) || !file.size || file.size > 512 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type);
      setInvalid(bad);
      if (bad) event.preventDefault();
    }}>
      <div>
        <label htmlFor="image-search-file">{t("Ảnh sản phẩm", "Product image")} <span>JPEG, PNG, WebP · {t("tối đa", "max.")} 512 KB</span></label>
        <div className="image-picker">
          <ImagePlus aria-hidden="true" />
          <span aria-hidden="true">{filename || t("Chọn ảnh", "Choose image")}</span>
          <input id="image-search-file" name="image" type="file" accept="image/jpeg,image/png,image/webp" required
            aria-invalid={error === "invalid"} aria-describedby={error === "invalid" ? "image-feedback" : undefined}
            onChange={event => { setFilename(event.target.files?.[0]?.name ?? ""); setInvalid(false); }} />
        </div>
      </div>
      <div>
        <label htmlFor="image-search-category">{t("Loại sản phẩm", "Product category")} <span>{t("(không bắt buộc)", "(optional)")}</span></label>
        <Select name="category" items={options} defaultValue="">
          <SelectTrigger id="image-search-category"><SelectValue /></SelectTrigger>
          <SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <Button variant="zen" className="dir-g-button" type="submit" disabled={pending}><Search aria-hidden="true" />{pending ? t("Đang tìm…", "Searching…") : t("Tìm bằng ảnh", "Search by image")}</Button>
    </form>
    <div id="image-feedback" role="status" aria-live="polite">
      {error && <p>{error === "invalid" ? t("Ảnh không hợp lệ hoặc vượt quá 512 KB.", "The image is invalid or exceeds 512 KB.") : error === "auth" ? t("Vui lòng đăng nhập bằng tài khoản người mua.", "Please sign in as a buyer.") : t("Không thể tìm kiếm lúc này. Vui lòng thử lại.", "Search is unavailable. Please try again.")}</p>}
      {!invalid && !filename && state.results && (state.results.length ? <>
        <h3>{t("Sản phẩm tương tự", "Similar products")}</h3>
        <ul>{state.results.map(item => <li key={item.id}>
          <BuyerLink href={"/products/" + encodeURIComponent(item.sku) + "?" + query}>
            {item.image && <img src={item.image} alt="" width={72} height={72} />}
            <span><b>{item.name}</b><small>{item.sku}</small></span>
            <span><b>{money(item.price)}</b><small>{item.availability === "in-stock" ? t("Còn hàng", "In stock") : item.availability === "out-of-stock" ? t("Hết hàng", "Out of stock") : t("Chưa rõ tồn kho", "Stock unknown")}</small></span>
          </BuyerLink>
        </li>)}</ul>
      </> : <p>{t("Không tìm thấy sản phẩm.", "No products found.")}</p>)}
    </div>
  </section>;
}
