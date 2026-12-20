import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import Evidence from "../app/admin/evidence";

vi.mock("../app/admin/actions", () => ({ inspect: vi.fn(), race: vi.fn(), compare: vi.fn() }));
vi.mock("react", async original => {
  const { compare } = await import("../app/admin/actions");
  return {
    ...await original<typeof import("react")>(),
    useActionState: (action: unknown) => [action === compare ? {
      query: "zzqvnoresult Mouse", category: "mouse", label: "zzqvnoresult", observedAt: new Date(),
      keywords: [], hybrid: [], scoreFusion: [], fallback: false, index: "not-ready",
      rankSemantic: "not-run", scoreSemantic: "not-run",
    } : undefined, undefined, false],
  };
});

test.each([false, true])("no ranking terms are distinct from a provider failure (en=%s)", en => {
  const html = renderToStaticMarkup(createElement(Evidence, { en }));
  expect(html).toContain(en ? "zzqvnoresult Mouse" : "zzqvnoresult · Chuột");
  expect(html).toContain(en ? "No products matched your terms" : "Không tìm thấy sản phẩm nào khớp với từ bạn nhập");
  expect(html).not.toContain("market-rankings");
  expect(html).not.toContain(en ? "Voyage unavailable" : "Voyage không khả dụng");
});
