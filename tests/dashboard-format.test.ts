import { expect, test } from "vitest";
import { dayIn, formatDate, formatList, formatNumber, formatRelativeDays } from "../lib/dashboardblocks/format.ts";

test("dashboard formatters default to Vietnamese and isolate cached caller locales", () => {
  expect(formatNumber(1234.5)).toBe("1.234,5");
  expect(formatNumber(1234.5, { locale: "en-US" })).toBe("1,234.5");
  expect(formatNumber(1234.5)).toBe("1.234,5");
  expect(formatDate("2026-12-03", "month-long", "UTC")).toBe("Tháng 12");
  expect(formatDate("2026-12-03", "month-long", "UTC", "en-US")).toBe("December");
  expect(formatList(["A", "B"])).toBe("A và B");
  expect(formatRelativeDays(1, "long", "en-US")).toBe("tomorrow");
  expect(dayIn("2026-12-03T18:00:00Z", "Asia/Ho_Chi_Minh")).toBe("2026-12-04");
});
