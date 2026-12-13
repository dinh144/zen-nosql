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
}: {
  scene: Scene;
  lang: number;
  onLoading: (loading: boolean) => void;
  onError: () => void;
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
      <h2>{t("Kiểm tra nhận diện", "Review labels")}</h2>
      <p className="form-hint">{t("Sửa danh mục và mô tả trước khi phối. Số thứ tự khớp với nhãn trên ảnh.", "Check each category and description. The numbers match the labels on your photo.")}</p>
      {scene.slots.map((slot, i) => (
        <fieldset key={i} className={slot.uncertain ? "uncertain" : undefined}>
          <legend>
            {i + 1} ·{" "}
            {slot.uncertain
              ? t("Cần xác nhận", "Uncertain")
              : labels[slot.category][lang]}
          </legend>
          <select
            id={"review-" + i}
            name={"c" + i}
            aria-label={t("Danh mục ", "Category ") + (i + 1)}
            defaultValue={categories.indexOf(slot.category)}
          >
            {categories.map((c, j) => (
              <option key={c} value={j}>
                {labels[c][lang]}
              </option>
            ))}
          </select>
          <textarea
            rows={2}
            name={"a" + i}
            aria-label={t("Đặc điểm ", "Attributes ") + (i + 1)}
            defaultValue={slot.attributes}
            required
            maxLength={160}
          />
        </fieldset>
      ))}
      {error && (
        <p role="alert">
          {t("Không thể lưu. Hãy thử lại.", "Could not save. Try again.")}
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
