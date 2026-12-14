export function pageTitle({ lang }: { lang?: string }, vi: string, en: string) {
  return { title: (lang === "en" ? en : vi) + " · zen" };
}
