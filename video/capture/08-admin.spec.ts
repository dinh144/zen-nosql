import { test, expect } from "@playwright/test";
import { take } from "./session";

test("admin sales, fixture rankings and historical benchmark", () => take("08-admin", "admin", async (page, click) => {
  await expect(page.locator(".market-sales-chart")).toBeVisible();
  await page.waitForTimeout(3000);
  const evidence = page.locator("#mongodb-evidence");
  await evidence.locator("#market-search-example").selectOption("lamp");
  await click(evidence.getByRole("button", { name: "So sánh trực tiếp" }));
  const comparisons = evidence.locator(".market-rankings");
  await expect(comparisons.getByRole("heading", { name: "Chỉ từ khóa" })).toBeVisible({ timeout: 35000 });
  await expect(comparisons.getByRole("heading", { name: "$scoreFusion" })).toBeVisible();
  const ranks = comparisons.locator(":scope > div").filter({ has: page.getByRole("heading", { name: "$rankFusion" }) });
  await expect(ranks).toContainText(/Hạng ngữ nghĩa\s+\d/i);
  await comparisons.scrollIntoViewIfNeeded();
  await page.waitForTimeout(7800);
  const benchmark = page.getByRole("region", { name: "Đo kiểm lượng tử hóa véc-tơ" });
  await expect(benchmark).toContainText("50 truy vấn");
  for (const value of ["0,91", "1,00", "29,55", "25,10", "19.599.360", "15.634.432"]) {
    await expect(benchmark.getByRole("cell", { name: value, exact: true })).toBeVisible();
  }
  await benchmark.evaluate(node => node.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(21000);
}, { startPath: "/admin?end=2026-12-13&lang=vi&theme=light" }));
