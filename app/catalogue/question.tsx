"use client";

import { ArrowDownRight, ArrowUpRight, Search, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState, type FormEvent } from "react";
import { catalogueCopy, type Citation } from "../../lib/assistant/qa-contract";
import { categories, features, labels } from "../../lib/model";
import { ZenMark } from "../zen-mark";

const attributeLabels: Record<string, [string, string]> = {
  finish: ["Bề mặt", "Finish"], shade: ["Chụp đèn", "Shade"], width: ["Chiều rộng", "Width"], fit: ["Kiểu đeo", "Fit"],
  layout: ["Bố cục phím", "Keyboard layout"], grip: ["Kiểu cầm", "Grip"], back: ["Tựa lưng", "Backrest"], depth: ["Chiều sâu", "Depth"],
  tiers: ["Số tầng", "Tiers"], species: ["Loại cây", "Species"], surface: ["Chất liệu bề mặt", "Surface material"],
};
type Result = { answer: string; citations: Citation[]; hybrid: boolean };

export default function CatalogueQuestion({ locale }: { locale: "vi" | "en" }) {
  const language = locale === "en" ? 1 : 0;
  const t = (vi: string, en: string) => language ? en : vi;
  const vnd = new Intl.NumberFormat(t("vi-VN", "en"), { style: "currency", currency: "VND" });
  const insufficient = catalogueCopy[locale].insufficient;
  const reduced = useReducedMotion();
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [priceQuestion, setPriceQuestion] = useState(false);
  const citations = result?.citations ?? [];
  const offers = citations.flatMap((item, index) => item.variants.map((variant) => ({ item, index, variant })));
  if (priceQuestion) offers.sort((a, b) => a.variant.price - b.variant.price);
  const bySeller = Map.groupBy(offers, ({ item }) => item.seller);
  const sharedImages = new Set(citations.flatMap(({ image }, index) =>
    image && citations.some((other, i) => i !== index && other.image === image) ? [image] : []));
  const sharedGrip = citations[0]?.attributes.grip;
  const sameGrip = citations.length > 1 && sharedGrip && citations.every(({ attributes }) => attributes.grip === sharedGrip);
  function attributeValue(key: string, value: string) {
    if (key === "grip" && value === "palm") return t("Cầm bằng lòng bàn tay", "Palm grip");
    if (key === "grip" && value === "claw") return t("Cầm kiểu móng vuốt", "Claw grip");
    return value;
  }
  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const { category, question } = Object.fromEntries(new FormData(event.currentTarget));
    setPriceQuestion(/(?:^|[^\p{L}])(?:giá|price|cost)(?!\p{L})/iu.test(String(question)));
    setPending(true);
    setResult(null);
    try {
      const response = await fetch("/api/assistant/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept-Language": locale },
        body: JSON.stringify({ category, question }),
      });
      const data = await response.json();
      setResult(response.ok ? data : { answer: data.error ?? data.answer ?? insufficient, citations: [], hybrid: false });
    } catch {
      setResult({ answer: insufficient, citations: [], hybrid: false });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="dir-g-catalogue-grid">
      <form className="catalogue-query dir-g-panel" onSubmit={ask}>
        <fieldset className="dir-g-question" disabled={pending}>
          <h2><Search aria-hidden="true" /> {t("Tra cứu sản phẩm", "Find products")}</h2>
          <label>{t("Danh mục", "Category")} <select name="category">
            {categories.map((category) => <option key={category} value={category}>{labels[category][language]}</option>)}
          </select></label>
          <label>{t("Câu hỏi", "Question")} <textarea name="question" maxLength={400} rows={3}
            placeholder={t("Ví dụ: Chuột nào còn hàng?", "Example: Which mice are in stock?")} required /></label>
          <button type="submit" className="dir-g-button">{t("Gửi câu hỏi", "Ask question")}</button>
        </fieldset>
      </form>
      <div className="dir-g-evidence" aria-busy={pending}>
        <section className="dir-g-panel dir-g-answer">
          <h2><Sparkles aria-hidden="true" /> {t("Câu trả lời", "Answer")}</h2>
          <p role="status" className="zen-status">
            {(pending || result) && <ZenMark state={pending ? "reading" : result?.citations.length ? "success" : "idle"} />}
            {pending ? t("Đang tìm sản phẩm…", "Looking up products…")
              : offers.length > 0 ? t(`${offers.length} mã sản phẩm`, `Matching SKUs: ${offers.length}`) : result?.answer}
          </p>
          {offers.length > 0 && (
            <>
              {sharedImages.size > 0 && <figure className="catalogue-shared-image">
                {[...sharedImages].map((image) => <img key={image} src={image} alt="" loading="lazy" />)}
                <figcaption>
                  {t("Ảnh minh họa dùng chung", "Shared product image")}
                  {sameGrip && <small>{attributeValue("grip", sharedGrip)}</small>}
                </figcaption>
              </figure>}
              <ul className="catalogue-offers" aria-label={t("Giá và mã sản phẩm", "Prices and SKUs")}>
                {[...bySeller].map(([seller, group]) => (
                  <li key={seller} className="catalogue-seller-group">
                    <h3>{seller}</h3>
                    <ul>
                      {group.map(({ item, index, variant }) => {
                        const feature = features[item.category];
                        const differs = citations.some(other => other.attributes[feature] !== item.attributes[feature]);
                        const finish = item.attributes.finish;
                        const differsInFinish = finish && citations.some(other => other.attributes.finish !== finish);
                        const describeProduct = item.variants.length === 1 || variant === item.variants[0];
                        const difference = describeProduct && differs && item.attributes[feature]
                          ? attributeValue(feature, item.attributes[feature])
                          : describeProduct && differsInFinish
                            ? t("Bề mặt ", "Finish ") + finish
                            : t("Danh mục chưa ghi nhận khác biệt nào khác.", "No further difference is recorded.");
                        return <li key={variant.sku}>
                          <a href={"#nguon-" + index}>
                            <span>{variant.sku}<small>{difference}</small></span>
                            <small className="catalogue-stock">{variant.available === null ? t("Chưa rõ tồn kho", "Stock unknown") : t(`Còn ${variant.available}`, `${variant.available} in stock`)}</small>
                            <b>{vnd.format(variant.price)}</b><ArrowDownRight aria-hidden="true" />
                          </a>
                        </li>;
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
              <details>
                <summary>{citations.length} {t("sản phẩm tham khảo", citations.length === 1 ? "catalogue entry" : "catalogue entries")}</summary>
                {!result?.hybrid && <p>{t("Kết quả tìm kiếm theo từ khóa.", "Keyword search results.")}</p>}
                <ul aria-label={t("Nguồn trong danh mục", "Catalogue sources")}>
                  {citations.map((item, index) => (
                    <li key={item._id}><a href={"#nguon-" + index}>{item.seller} · {item.name}<ArrowDownRight aria-hidden="true" /></a></li>
                  ))}
                </ul>
              </details>
            </>
          )}
        </section>
        {pending && <div className="dir-g-records catalogue-loading" aria-hidden="true"><span /><span /><span /></div>}
        {citations.length > 0 && (
          <div className="dir-g-records">
            {citations.map((item, index) => (
              <motion.article className="dir-g-panel" key={item._id} id={"nguon-" + index} tabIndex={-1}
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduced ? 0 : 0.18, delay: reduced ? 0 : index * 0.05 }}>
                {item.image && !sharedImages.has(item.image) && <img src={item.image} alt="" loading="lazy" />}
                <h2>{item.seller} · {item.name}<ArrowUpRight aria-hidden="true" /></h2>
                <ul>{item.variants.map((v) => (
                  <li key={v.sku} className="catalogue-variant">
                    <span>SKU {v.sku}</span><strong>{vnd.format(v.price)}</strong>
                    <small>{v.available === null ? t("Chưa rõ số lượng", "Stock level unknown") : t("Còn " + v.available, v.available + " in stock")}</small>
                  </li>
                ))}</ul>
                <details>
                  <summary>{t("Thông số", "Specifications")}</summary>
                  <dl>{Object.entries(item.attributes).map(([key, value]) => (
                    <div key={key}><dt>{attributeLabels[key]?.[language] ?? key}</dt><dd>{attributeValue(key, value)}</dd></div>
                  ))}</dl>
                </details>
              </motion.article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
