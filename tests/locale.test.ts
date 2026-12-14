import { expect, test } from "vitest";
import { pageTitle } from "../app/page-title";

test("English pages publish English descriptions and Open Graph locale", () => {
  expect(pageTitle({ lang: "en" }, "Giỏ hàng", "Cart")).toMatchObject({
    description: expect.stringContaining("desk"), openGraph: { locale: "en_GB", alternateLocale: "vi_VN" },
  });
  expect(pageTitle({}, "Giỏ hàng", "Cart")).toMatchObject({ openGraph: { locale: "vi_VN" } });
});
