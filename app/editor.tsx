"use client";
import { useState } from "react";
import { categories, labels, type Scene } from "../lib/model";
import type { SetSlot } from "../lib/match";
import { correct } from "./actions";
export default function Editor({
  scene,
  lang,
  onSave,
}: {
  scene: Scene;
  lang: number;
  onSave: (scene: Scene, groups: SetSlot[], hybrid: boolean) => void;
}) {
  const t = (vi: string, en: string) => (lang ? en : vi);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  return (
    <form
      action={async (data) => {
        const slots = scene.slots.map((slot, i) => ({
          ...slot,
          category: categories[Number(data.get("c" + i))],
          attributes: String(data.get("a" + i)),
          uncertain: false,
        }));
        setLoading(true);
        const updated = await correct(scene._id, slots);
        setLoading(false);
        if (updated) onSave(updated.scene, updated.groups, updated.hybrid);
        else setError(true);
      }}
    >
      <h2>{t("Kiểm tra nhận diện", "Review labels")}</h2>
      {scene.slots.map((slot, i) => (
        <fieldset key={i}>
          <legend>
            {i + 1} ·{" "}
            {slot.uncertain
              ? t("Cần xác nhận", "Uncertain")
              : labels[slot.category][lang]}
          </legend>
          <select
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
          <input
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
        {loading
          ? t("Đang tìm…", "Searching…")
          : t("Lưu và phối", "Save and match")}
      </button>
    </form>
  );
}
