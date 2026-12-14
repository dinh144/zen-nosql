"use client";
import { useState } from "react";
import { categories, labels, type Scene } from "../lib/model";
import type { SetSlot } from "../lib/match";
import { correct } from "./actions";
import { ZenMark } from "./zen-mark";
export default function Editor({
  scene,
  lang,
  onSave,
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
  onSave: (scene: Scene, groups: SetSlot[], hybrid: boolean) => void;
}) {
  const t = (vi: string, en: string) => (lang ? en : vi);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  return (
    <form
      onSubmit={() => {
        setLoading(true);
        onLoading(true);
      }}
      action={async (data) => {
        const slots = scene.slots.map((slot, i) => ({
          ...slot,
          category: categories[Number(data.get("c" + i))],
          attributes: String(data.get("a" + i)),
          uncertain: false,
        }));
        setError(false);
        try {
          const updated = await correct(scene._id, slots);
          if (updated) onSave(updated.scene, updated.groups, updated.hybrid);
          else {
            setError(true);
            onError();
          }
        } catch {
          setError(true);
          onError();
        } finally {
          onLoading(false);
          setLoading(false);
        }
      }}
    >
      <h2>{t("Kiểm tra các món trong ảnh", "Review the items in your photo")}</h2>
      <p className="form-hint">{t("Chọn số trên ảnh để xem và sửa loại sản phẩm hoặc mô tả.", "Select a number on the photo to review or edit the category and description.")}</p>
      <div className="review-objects" aria-label={t("Món trong ảnh", "Items in your photo")}>
        {scene.slots.map((slot, index) => (
          <button type="button" key={index} aria-pressed={active === index}
            onClick={() => onSelect(index)}>
            <span className="match-number">{index + 1}</span>
            {labels[slot.category][lang]}
          </button>
        ))}
      </div>
      {scene.slots.map((slot, i) => (
        <fieldset key={i} className={slot.uncertain ? "uncertain" : undefined} hidden={active !== i}>
          <legend>{i + 1} · {labels[slot.category][lang]}</legend>
          {slot.uncertain && (
            <p className="review-uncertain">{t(
              "zen có thể đã nhận nhầm món này. Hãy kiểm tra lại loại sản phẩm.",
              "zen may have misidentified this item. Please check the category.",
            )}</p>
          )}
          <label>{t("Loại sản phẩm", "Category")}
            <select id={"review-" + i} name={"c" + i} defaultValue={categories.indexOf(slot.category)}>
              {categories.map((c, j) => <option key={c} value={j}>{labels[c][lang]}</option>)}
            </select>
          </label>
          <label>{t("Mô tả", "Description")}
            <textarea rows={3} name={"a" + i} defaultValue={slot.attributes}
              maxLength={160} required={active === i} />
          </label>
        </fieldset>
      ))}
      {error && (
        <p role="alert">
          {t("Chưa thể cập nhật bộ sản phẩm. Vui lòng thử lại.", "We couldn’t update your set. Please try again.")}
        </p>
      )}
      <button disabled={loading} className="buy">
        {loading && <ZenMark state="loading" />}
        {loading
          ? t("Đang tìm…", "Searching…")
          : t("Lưu và phối", "Save and match")}
      </button>
    </form>
  );
}
