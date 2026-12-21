import { categories, labels } from "../../../lib/model";
import { portraitStyles } from "../../../lib/portraits";
import { attribute, type Language } from "../../catalogue/display";

export function styleGroups(lang: Language) {
  return categories.map((category) => ({
    label: labels[category][lang === "vi" ? 0 : 1],
    styles: portraitStyles.filter((style) => style.category === category).map(({ image, attributes }) => ({
      image, label: Object.entries(attributes).map(([key, value]) => attribute(lang, key, value)).join(" · "),
    })),
  }));
}
