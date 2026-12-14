"use client";
import { Button } from "../components/ui/button";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { sceneCorrectionInput } from "../lib/forms/studio";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { FieldSet, FieldLegend } from "@/components/ui/field";
import { useState } from "react";
import { X } from "lucide-react";
import { categories, labels, type Scene } from "../lib/model";
import type { SetSlot } from "../lib/match";
import { correct } from "./actions";
import { ZenMark } from "./zen-mark";
export default function Editor({
  scene,
  lang,
  onSave,
  onSample,
  onLoading,
  onError,
  active,
  onSelect,
}: {
  scene: Scene;
  lang: number;
  onLoading: (loading: boolean) => void;
  onError: () => void;
  active: number;
  onSelect: (index: number) => void;
  onSave: (scene: Scene, groups: SetSlot[], hybrid: boolean, removed?: Scene["slots"][number]["category"]) => void;
  onSample: () => void;
}) {
  const t = (vi: string, en: string) => (lang ? en : vi);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<"search" | "save" | "remove" | null>(null);
  const initialSlots = scene.slots.map(({ box, ...slot }) => ({
    ...slot, box: [box[0], box[1], box[2], box[3]] as [number, number, number, number],
  }));
  const validate = zodResolver(sceneCorrectionInput(lang ? "en" : "vi"));
  const review = useForm<Parameters<typeof validate>[0]>({
    resolver: (values, context, options) => {
      // Ignore the discarded label's draft only in the submission copy.
      const slots = values.slots.map((slot, i) => i === values.remove ? initialSlots[i] : slot);
      return validate({ ...values, slots }, context, options);
    },
    defaultValues: { id: scene._id, slots: initialSlots },
  });
  async function save(remove?: number) {
    if (loading) return;
    review.setValue("remove", remove);

    await review.handleSubmit(async ({ slots }) => {
      setLoading(true);
      onLoading(true);
      setError(null);
      try {
        const updated = await correct(scene._id, slots.map(slot => ({ ...slot, uncertain: false })), remove);
        if (updated && "groups" in updated) {
          const selected = remove !== undefined && remove < active ? active - 1 : active;
          const next = Math.max(0, Math.min(selected, updated.scene.slots.length - 1));
          onSelect(next);
          onSave(updated.scene, updated.groups, updated.hybrid, remove === undefined ? undefined : scene.slots[remove].category);
          if (remove !== undefined) requestAnimationFrame(() => {
            (document.getElementById("offer-" + next) ??
              document.querySelector<HTMLButtonElement>(".studio-g-set .boardTitle button"))?.focus();
          });
        } else {
          setError(remove !== undefined ? "remove" : updated?.searchUnavailable ? "search" : "save");
          onError();
        }
      } catch {
        setError(remove !== undefined ? "remove" : "save");
        onError();
      } finally {
        onLoading(false);
        setLoading(false);
      }
    }, errors => {
      const index = scene.slots.findIndex((_, i) => errors.slots?.[i]);
      if (index >= 0) {
        onSelect(index);
        const field = errors.slots?.[index]?.category ? "category" : "attributes";
        requestAnimationFrame(() => review.setFocus(`slots.${index}.${field}`));
      }
      setError(remove === undefined ? "save" : "remove");
      onError();
    })();
  }
  const invalid = scene.slots.findIndex((_, i) => review.formState.errors.slots?.[i]);
  if (!scene.slots.length) return (
    <div>
      <h2>{t("Ảnh này không còn nhãn", "No labels left on this photo")}</h2>
      <p>{t("Tải ảnh khác hoặc thử ảnh mẫu để phối bộ mới.", "Upload another photo or try the sample to build a new set.")}</p>
      <Button variant="zen" type="button" className="link" onClick={onSample}>{t("Phối với ảnh mẫu", "Build with the sample photo")}</Button>
    </div>
  );
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      void save();
    }}>
      <h2>{t("Kiểm tra các món trong ảnh", "Review the items in your photo")}</h2>
      <p className="form-hint">{t("Chọn số để sửa nhãn. Nhấn × để bỏ món và phối lại ngay.", "Select a number to edit its label. Press × to remove the item and rematch now.")}</p>
      {error && <div className="studio-recovery">
        <p role="alert">{invalid >= 0
          ? t(`Kiểm tra nhãn ${invalid + 1} · ${labels[scene.slots[invalid].category][lang]}. Chọn loại sản phẩm và nhập mô tả.`,
              `Check label ${invalid + 1} · ${labels[scene.slots[invalid].category][lang]}. Choose a category and enter a description.`)
          : error === "remove"
          ? t("Chưa bỏ được món này. Nhãn vẫn được giữ nguyên.", "Couldn’t remove the item. Your labels are unchanged.")
          : error === "search"
          ? t("Nhãn đã lưu. Tìm kiếm sản phẩm đang gián đoạn.", "Your labels are saved. Product search is temporarily unavailable.")
          : t("Chưa thể cập nhật bộ sản phẩm.", "We couldn’t update your set.")}</p>
        {error !== "remove" && <Button variant="zen" type="submit" className="buy" disabled={loading}>{t("Thử lại", "Try again")}</Button>}
        <Button variant="zen" type="button" className="link studio-g-retry-sample" onClick={onSample}>
          {t("Phối với ảnh mẫu", "Build with the sample photo")}
        </Button>
      </div>}

      <div className="review-objects" aria-label={t("Món trong ảnh", "Items in your photo")}>
        {scene.slots.map((slot, index) => (
          <div key={index} style={{ display: "flex", gap: 4 }}>
            <Button variant="zen" type="button" aria-pressed={active === index} style={{ flex: 1 }}
              onClick={() => onSelect(index)}>
              <span className="match-number">{index + 1}</span>
              {labels[slot.category][lang]}
            </Button>
            <Button variant="zen" type="button" disabled={loading}
              aria-label={t("Bỏ món", "Remove item") + " " + (index + 1) + " · " + labels[slot.category][lang]}
              title={t("Bỏ món và phối lại", "Remove item and rematch")}
              onClick={() => void save(index)}>
              <X size={16} aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>
      {scene.slots.map((slot, i) => (
        <FieldSet key={i} disabled={loading} className={slot.uncertain ? "uncertain" : undefined} hidden={active !== i}>
          <FieldLegend>{i + 1} · {labels[slot.category][lang]}</FieldLegend>
          {slot.uncertain && (
            <p className="review-uncertain">{t(
              "zen có thể đã nhận nhầm món này. Hãy kiểm tra lại loại sản phẩm.",
              "zen may have misidentified this item. Please check the category.",
            )}</p>
          )}
          <label>{t("Loại sản phẩm", "Category")}
            <NativeSelect className="w-full" id={"review-" + i} {...review.register(`slots.${i}.category`)}>
              {categories.map(c => <NativeSelectOption key={c} value={c}>{labels[c][lang]}</NativeSelectOption>)}
            </NativeSelect>
          </label>
          <label>{t("Mô tả", "Description")}
            <Textarea rows={3} className="field-sizing-fixed min-h-0" {...review.register(`slots.${i}.attributes`)}
              maxLength={160} required={active === i} />
          </label>
        </FieldSet>
      ))}
      {(!error || error === "remove") && <Button variant="zen" type="submit" disabled={loading} className="buy">
        {loading && <ZenMark state="loading" />}
        {loading ? t("Đang tìm…", "Searching…") : t("Lưu và phối", "Save and match")}

      </Button>}
    </form>
  );
}
