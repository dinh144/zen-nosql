import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { QuantizationBenchmark } from "../app/admin/quantization";

test.each([
  { lang: "en", date: "20 December 2026", sample: "50 queries", historical: "not live deployment metrics", values: ["0.91", "1.00", "29.55", "25.10", "19,599,360", "15,634,432"] },
  { lang: "vi", date: "20 tháng 12 năm 2026", sample: "50 truy vấn", historical: "không phải số liệu của hệ thống đang chạy", values: ["0,91", "1,00", "29,55", "25,10", "19.599.360", "15.634.432"] },
] as const)("renders the dated benchmark and both index columns in $lang", ({ lang, date, sample, historical, values }) => {
  const html = renderToStaticMarkup(createElement(QuantizationBenchmark, { lang }));

  expect(html).toContain(`<time dateTime="2026-12-20">${date}</time>`);
  expect(html).toContain(sample);
  expect(html).toContain(historical);
  expect([...html.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map(match => match[1]).slice(1)).toEqual(["Scalar", "Float"]);
  expect([...html.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map(match => match[1])).toEqual(values);
  expect(html.match(/scope="row"/g)).toHaveLength(3);
});
