import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { ChartStyle } from "../components/ui/chart.tsx";

test("chart style discards unsafe names and values before writing a style element", () => {
  const boundary = "</style><discard/>";
  const html = renderToStaticMarkup(createElement(ChartStyle, {
    id: "chart-sales",
    config: {
      [boundary]: { color: "red" },
      unsafe: { color: boundary },
      external: { color: "url()" },
      series: { theme: { light: "var(--chart-accent)", dark: "oklch(60% 0.14 220)" } },
    },
  }));
  expect(html).toContain("--color-series: var(--chart-accent);");
  expect(html).toContain("--color-series: oklch(60% 0.14 220);");
  expect(html).not.toContain("discard");
  expect(html).not.toContain("--color-unsafe");
  expect(html).not.toContain("--color-external");
  expect(html.match(/<\/style>/g)).toHaveLength(1);
  expect(renderToStaticMarkup(createElement(ChartStyle, {
    id: boundary, config: { series: { color: "#ff0" } },
  }))).toBe("");
});
