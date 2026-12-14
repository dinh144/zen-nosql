export function pageTitle({ lang }: { lang?: string }, vi: string, en: string) {
  const english = lang === "en";
  const title = (english ? en : vi) + " · zen";
  const description = english ? "Build a desk setup that fits your budget." : "Phối góc làm việc theo ngân sách của bạn.";
  return { title, description, openGraph: {
    title, description, type: "website" as const,
    locale: english ? "en_GB" : "vi_VN", alternateLocale: english ? "vi_VN" : "en_GB",
  } };
}
