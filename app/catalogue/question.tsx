"use client";

import { Button } from "../../components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BuyerLink as Link } from "@/app/route-loading";
import { ArrowDownRight, ArrowUpRight, Search, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { nativeQuestion } from "./native-question";
import { useActionState, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { catalogueQuestionInput } from "@/lib/forms/queries";
import { FieldSet } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { asksPrice, catalogueCopy, type Citation } from "../../lib/assistant/qa-contract";
import { features, labels, type Category } from "../../lib/model";
import { ZenMark } from "../zen-mark";

import { attributeLabels, attribute, formatCount, priceFormatter } from "./display";
type Result = { answer: string; citations: Citation[]; hybrid: boolean; grid?: boolean };

export default function CatalogueQuestion({ action, locale, category, theme }: { action: (previous: unknown, form: FormData) => ReturnType<typeof nativeQuestion>; theme: string; locale: "vi" | "en"; category: Category }) {
  const language = locale === "en" ? 1 : 0;
  const money = priceFormatter(locale === "en");
  const t = (vi: string, en: string) => language ? en : vi;
  const stockLabel = (count: number) => locale === "en"
    ? formatCount(count, true) + " in stock" : "Còn " + formatCount(count, false);
  const insufficient = catalogueCopy[locale].insufficient;
  const reduced = useReducedMotion();
  const [initial, submit] = useActionState(action, null);
  const [result, setResult] = useState<Result | null>(initial);
  const [pending, setPending] = useState(false);
  const [priceQuestion, setPriceQuestion] = useState(initial?.priceQuestion ?? false);
  const citations = result?.citations ?? [];
  const offers = citations.flatMap((item, index) => item.variants.map((variant) => ({ item, index, variant })));
  if (priceQuestion) offers.sort((a, b) => a.variant.price - b.variant.price);
  const bySeller = Map.groupBy(offers, ({ item }) => item.seller);
  const sharedImages = new Set(citations.flatMap(({ image }, index) =>
    image && citations.some((other, i) => i !== index && other.image === image) ? [image] : []));
  const sharedGrip = citations[0]?.attributes.grip;
  const sameGrip = citations.length > 1 && sharedGrip && citations.every(({ attributes }) => attributes.grip === sharedGrip);
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { category, question: "" }, resolver: zodResolver(catalogueQuestionInput(locale)),
  });
  const ask = handleSubmit(async ({ question }) => {
    if (pending) return;
    setPriceQuestion(asksPrice(question));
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
  });

  return (
    <div className="dir-g-catalogue-grid">
      <form className="catalogue-query dir-g-panel" action={submit} onSubmit={ask}>
        <input type="hidden" name="category" value={category} />
        <FieldSet className="dir-g-question" disabled={pending}>
          <h2><Search aria-hidden="true" /> {t("Tra cứu sản phẩm", "Find products")}</h2>
          <p className="catalogue-question-category">{t("Danh mục", "Category")} · {labels[category][language]}
            {" · "}<a href="#catalogue-categories">{t("Đổi loại sản phẩm", "Change category")}</a>
          </p>
          <label>{t("Câu hỏi", "Question")} <Textarea {...register("question")} aria-invalid={!!errors.question}
            aria-describedby={errors.question && "question-error"} className="field-sizing-fixed" maxLength={400} rows={3}
            placeholder={t("Ví dụ: Chuột nào còn hàng?", "Example: Which mice are in stock?")} required /></label>
          {errors.question && <p role="alert" id="question-error">{errors.question.message}</p>}
          <Button variant="zen" type="submit" className="dir-g-button">{t("Gửi câu hỏi", "Ask question")}</Button>
        </FieldSet>
      </form>
      <div className="dir-g-evidence" aria-busy={pending}>
        {(pending || result) && <section className="dir-g-panel dir-g-answer">
          <h2><Sparkles aria-hidden="true" /> {t("Câu trả lời", "Answer")}</h2>
          <p role="status" className="zen-status">
            {(pending || result) && <ZenMark state={pending ? "reading" : result?.citations.length ? "success" : "idle"} />}
            {pending ? t("Đang tìm sản phẩm…", "Looking up products…")
              : offers.length > 0 ? t(`${formatCount(offers.length, locale === "en")} mã sản phẩm`, `Matching SKUs: ${formatCount(offers.length, locale === "en")}`) : result?.answer}
          </p>
          {offers.length > 0 && (
            <>
              {sharedImages.size > 0 && <figure className="catalogue-shared-image">
                {[...sharedImages].map((image) => <img key={image} src={image} alt="" loading="lazy" />)}
                <figcaption>
                  {t("Ảnh minh họa dùng chung", "Shared product image")}
                  {sameGrip && <small>{attribute(locale, "grip", sharedGrip)}</small>}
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
                          ? attribute(locale, feature, item.attributes[feature])
                          : describeProduct && differsInFinish
                            ? t("Màu ", "Finish ") + attribute(locale, "finish", finish)
                            : t("Danh mục chưa ghi nhận khác biệt nào khác.", "No other differences are listed.");
                        return <li key={variant.sku}>
                          <a href={"#nguon-" + index}>
                            <span>{variant.sku}<small>{difference}</small></span>
                            <Badge variant="inline" render={<small />} className="catalogue-stock">{variant.available === null ? t("Chưa rõ tồn kho", "Stock unknown") : stockLabel(variant.available)}</Badge>
                            <b>{money(variant.price)}</b><ArrowDownRight aria-hidden="true" />
                          </a>
                        </li>;
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
              <Collapsible defaultOpen={!!initial}>
                <CollapsibleTrigger type="button">{formatCount(citations.length, locale === "en")} {t("sản phẩm tham khảo", citations.length === 1 ? "catalogue entry" : "catalogue entries")}</CollapsibleTrigger>
                <CollapsibleContent keepMounted>
                  {result?.grid ? <p>{t("Câu trả lời chỉ dựa trên các sản phẩm đang hiển thị.", "This answer covers only the products shown on this page.")}</p> : !result?.hybrid && <p>{t("Kết quả tìm kiếm theo từ khóa.", "Keyword search results.")}</p>}
                  <ul aria-label={t("Nguồn trong danh mục", "Catalogue sources")}>
                    {citations.map((item, index) => (
                      <li key={item._id}><a href={"#nguon-" + index}>{item.seller} · {item.name}<ArrowDownRight aria-hidden="true" /></a></li>
                    ))}
                  </ul>
                </CollapsibleContent>
              </Collapsible>
            </>
          )}
        </section>}
        {pending && <div className="dir-g-records catalogue-loading" aria-hidden="true"><span /><span /><span /></div>}
        {citations.length > 0 && (
          <div className="dir-g-records">
            {citations.map((item, index) => (
              <motion.article className="dir-g-panel" key={item._id} id={"nguon-" + index} tabIndex={-1}
                initial={reduced || initial ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduced ? 0 : 0.18, delay: reduced ? 0 : index * 0.05 }}>
                {item.image && !sharedImages.has(item.image) && <img src={item.image} alt="" loading="lazy" />}
                <h2>{item.seller} · {item.name}<ArrowUpRight aria-hidden="true" /></h2>
                <ul>{item.variants.map((v) => (
                  <li key={v.sku} className="catalogue-variant">
                    <Link href={{ pathname: "/products/" + encodeURIComponent(v.sku), query: { lang: locale, theme } }}
                      className="citation-link" prefetch={false}>SKU {v.sku} <ArrowUpRight /></Link><strong>{money(v.price)}</strong>
                    <Badge variant="inline" render={<small />}>{v.available === null ? t("Chưa rõ số lượng", "Stock unknown") : stockLabel(v.available)}</Badge>
                  </li>
                ))}</ul>
                <Collapsible defaultOpen={!!initial}>
                  <CollapsibleTrigger type="button">{t("Thông số", "Specifications")}</CollapsibleTrigger>
                  <CollapsibleContent keepMounted>
                    <dl>{Object.entries(item.attributes).map(([key, value]) => (
                      <div key={key}><dt>{attributeLabels[key]?.[language] ?? key}</dt><dd>{attribute(locale, key, value)}</dd></div>
                    ))}</dl>
                  </CollapsibleContent>
                </Collapsible>
              </motion.article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
