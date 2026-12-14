import { expect, test, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Admin from "../app/admin/page";
import { requireRole } from "../app/navigation";

vi.mock(import("../app/navigation"), async original => ({
  ...await original(), Navigation: vi.fn(), requireRole: vi.fn(),
}));
vi.mock("../app/admin/evidence", () => ({ default: () => null }));
vi.mock("../app/seller/role-shell", () => ({ RoleShell: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("../lib/reports", () => ({
  adminReport: vi.fn().mockRejectedValue(new Error("MaxTimeMSExpired")),
}));

test("a report timeout offers a localized retry with preferences after the admin guard", async () => {
  for (const [lang, theme, label] of [["vi", "light", "Thử lại"], ["en", "dark", "Retry"]]) {
    const params = { lang, theme };
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve(params) }));
    expect(requireRole).toHaveBeenCalledWith("admin", params);
    expect(html).toContain('role="alert"');
    expect(html).toContain("/admin?lang=" + lang + "&amp;theme=" + theme);
    expect(html).toContain(label);
    expect(html).not.toContain("MaxTimeMSExpired");
  }
});
