import { describe, expect, test } from "vitest";
import type { ZodType } from "zod";
import {
  addSetInput, authInput, buyerReceiptInput, cartLineInput, productCreateInput, productEditInput, releaseInput, requoteInput, reserveInput, stockEditInput,
} from "../lib/forms/commerce.ts";
import { formFields, type FormLocale } from "../lib/forms/fields.ts";
import {
  adminComparisonInput, adminWeekInput, productCompareInput,
  sellerCursorInput, sellerInventoryInput, sellerPageInput, sellerReceiptInput, sellerSkuInput,
} from "../lib/forms/queries.ts";
import {
  applyPreviewInput, inlineSwapInput, photoFileInput, photoUploadInput, revisedBriefInput,
  sceneCorrectionInput, slotsInput, textPlanInput,
} from "../lib/forms/studio.ts";

const code = "ĐÈN 01+ABC123";
const maxSku = "A".repeat(64);
const revision = "a".repeat(36);
const stock = { sku: code, available: "10", held: "3", next: "0" };
const product = { sku: code, style: "/lamp.webp", name: " Đèn ", price: "120000", available: "3" };
const auth = { email: "  ZEN@example.test  ", password: "1234567890", mode: "login" };
const line = { sku: code, revision, action: "update", qty: "1" };
const offer = { sku: code, price: 100 };
const slot = { category: "lamp", box: [0, 0, 1, 1], attributes: " Đèn cam ", uncertain: false };
const selection = { sceneId: null, selected: [code], pinned: [false], budget: 1000000 };
const plan = { ...selection, request: " Thêm cây ", language: "vi", candidates: [[code]] };
const swap = { ...selection, candidates: [code], slot: 0, mode: "replace" };
const preview = { ...selection, next: [offer], limit: 1000000 };
const revised = { budget: 1000000, targets: [{ slot: 1, finish: null, required: false }], otherCommands: [] };
const png = new File(["x"], "desk.png", { type: "image/png" });
const large = new Uint8Array(5000001);
const maxPhoto = new File([large.subarray(0, 5000000)], "desk.png", { type: "image/png" });
const overPhoto = new File([large], "desk.png", { type: "image/png" });
const timestamp = "2026-03-01T00:00:00.000Z";
const compare = { category: "lamp", label: " Orange dome " };

type Case = {
  name: string;
  schema: (locale: FormLocale) => ZodType;
  valid: unknown;
  boundary: unknown;
  invalid: unknown;
  messages: [string, string];
};
const planMessage: [string, string] = ["zen chưa xử lý được yêu cầu này.", "zen couldn’t process this request."];
const sizeMessage: [string, string] = ["Chưa thể cập nhật bộ sản phẩm.", "We couldn’t update your set."];
const photoMessage: [string, string] = ["Không đọc được ảnh.", "We couldn’t read the photo."];
const skuMessage: [string, string] = ["Mã sản phẩm không hợp lệ.", "Invalid SKU."];
const cases: Case[] = [
  { name: "credentials", schema: authInput, valid: auth, boundary: { ...auth, password: "p".repeat(128), mode: "register" },
    invalid: { ...auth, password: "p".repeat(129) }, messages: ["Kiểm tra lại email", "Check your email"] },
  { name: "line change", schema: cartLineInput, valid: line, boundary: { ...line, qty: "2147483647" },
    invalid: { ...line, qty: "2147483648" }, messages: ["Chưa cập nhật được món này.", "Couldn’t update this item."] },
  { name: "requote", schema: requoteInput, valid: { ...line, quantity: "1" }, boundary: { ...line, quantity: "0" },
    invalid: { ...line, quantity: "01" }, messages: ["Số lượng hoặc mã sản phẩm", "Invalid quantity or SKU."] },
  { name: "reserve", schema: reserveInput, valid: { revision: "00000000-0000-0000-0000-000000000000" },
    boundary: { revision }, invalid: { revision: revision + "a" }, messages: ["Giỏ hàng, giá", "Your cart, prices"] },
  { name: "release", schema: releaseInput, valid: { id: revision }, boundary: { id: "O1" },
    invalid: { id: ["O1"] }, messages: ["Chưa thể hoàn tất.", "Couldn’t complete the request."] },
  { name: "buyer receipt", schema: buyerReceiptInput, valid: "O1", boundary: "O123456789012", invalid: "O1234567890123",
    messages: ["Mã đơn không hợp lệ.", "Invalid receipt ID."] },
  { name: "set to cart", schema: addSetInput, valid: [offer], boundary: Array(8).fill(offer),
    invalid: Array(9).fill(offer), messages: ["Bộ sản phẩm không hợp lệ.", "Invalid set."] },
  { name: "stock edit", schema: stockEditInput, valid: stock, boundary: { ...stock, held: "1", next: "2147483646" },
    invalid: { ...stock, held: "1", next: "2147483647" }, messages: ["Nhập số nguyên mới", "Enter a different whole number"] },
  { name: "product create", schema: productCreateInput, valid: product, boundary: { ...product, price: "1", available: "0" },
    invalid: { ...product, price: "0" }, messages: ["Nhập giá là số nguyên", "Enter a whole price"] },
  { name: "product edit", schema: productEditInput, valid: product, boundary: { ...product, name: "n".repeat(80) },
    invalid: { ...product, name: "n".repeat(81) }, messages: ["Nhập tên sản phẩm", "Enter a product name"] },
  { name: "product comparison", schema: productCompareInput, valid: { sku: code, with: "G0" },
    boundary: { sku: code, with: maxSku }, invalid: { sku: code, with: code }, messages: skuMessage },
  { name: "seller report page", schema: sellerPageInput, valid: 0, boundary: 500, invalid: 501,
    messages: ["Trang không hợp lệ.", "Invalid page."] },
  { name: "seller inventory query", schema: sellerInventoryInput, valid: { sku: " " + code + " " },
    boundary: { page: "501" }, invalid: { page: "502" }, messages: ["Trang không hợp lệ.", "Invalid page."] },
  { name: "seller inventory SKU", schema: sellerSkuInput, valid: code, boundary: maxSku, invalid: maxSku + "x", messages: skuMessage },
  { name: "seller order cursor", schema: sellerCursorInput, valid: timestamp + "~O1",
    boundary: timestamp + "~" + "a".repeat(129), invalid: timestamp + "~",
    messages: ["Trang đơn hàng không hợp lệ.", "Invalid order page."] },
  { name: "seller receipt", schema: sellerReceiptInput, valid: { receipt: " #O1 " },
    boundary: { receipt: "#" + "x".repeat(128) }, invalid: { receipt: "#".padEnd(130, "x") },
    messages: ["Mã đơn không hợp lệ.", "Invalid receipt ID."] },
  { name: "admin week", schema: locale => adminWeekInput("2026-12-14", locale), valid: { end: "2024-02-29" },
    boundary: { end: "2026-12-14", exclude: "1" }, invalid: { end: "2026-12-15" }, messages: ["Nhập ngày hợp lệ", "Enter a valid date"] },
  { name: "admin comparison", schema: adminComparisonInput, valid: compare, boundary: { ...compare, label: "x".repeat(120) },
    invalid: { ...compare, label: " " }, messages: ["Chọn loại sản phẩm", "Choose a product category"] },
  { name: "photo file", schema: photoFileInput, valid: png, boundary: maxPhoto, invalid: overPhoto, messages: photoMessage },
  { name: "photo upload", schema: photoUploadInput, valid: { file: png, language: "en" }, boundary: { file: maxPhoto },
    invalid: { file: "desk.png" }, messages: photoMessage },
  { name: "review slots", schema: slotsInput, valid: [slot], boundary: Array(8).fill(slot),
    invalid: [{ ...slot, box: [0.5, 0, 0.3, 1] }], messages: sizeMessage },
  { name: "correction", schema: sceneCorrectionInput, valid: { id: revision, slots: [slot] },
    boundary: { id: revision, slots: [slot], remove: 0 }, invalid: { id: revision, slots: [slot], remove: 1 }, messages: sizeMessage },
  { name: "inline swap", schema: inlineSwapInput, valid: swap, boundary: { ...swap, budget: 5000000 },
    invalid: { ...swap, pinned: [true] }, messages: ["Chưa tìm được món thay thế", "No suitable replacement"] },
  { name: "text plan", schema: textPlanInput, valid: plan, boundary: { ...plan, request: "x".repeat(300) },
    invalid: { ...plan, request: "x".repeat(301) }, messages: planMessage },
  { name: "revised brief", schema: locale => revisedBriefInput(5000000, locale), valid: revised,
    boundary: { ...revised, budget: 5000000 }, invalid: { ...revised, targets: [...revised.targets, ...revised.targets] }, messages: planMessage },
  { name: "apply preview", schema: applyPreviewInput, valid: preview, boundary: { ...preview, limit: 5000000 },
    invalid: { ...preview, limit: 5050000 }, messages: ["Giá hoặc tồn kho đã thay đổi.", "Prices or stock changed."] },
];

describe.each(["vi", "en"] as const)("%s form schemas", locale => {
  test.each(cases)("$name accepts valid and boundary input and localizes rejection", ({ schema, valid, boundary, invalid, messages }) => {
    const parse = schema(locale);
    expect(parse.safeParse(valid).success).toBe(true);
    expect(parse.safeParse(boundary).success).toBe(true);
    const result = parse.safeParse(invalid);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toContain(messages[locale === "vi" ? 0 : 1]);
  });
});

test("reads native submitters and rejects repeated scalars while remove ignores qty", () => {
  const form = new FormData();
  form.append("$ACTION_ID_fixture", "irrelevant");
  form.append("action", "remove");
  form.append("qty", new File([], "not-a-quantity"));
  form.append("qty", "");
  const read = () => ({ ...formFields(form, ["action", "qty"]), sku: code, revision });
  expect(cartLineInput().parse(read())).toEqual({ action: "remove", sku: code, revision });
  form.append("action", "update");
  expect(cartLineInput().safeParse(read()).success).toBe(false);
  expect(formFields(null, ["file"])).toEqual({ file: undefined });
});

test("preserves normalized values, legacy query fallbacks and strict JSON fields", () => {
  expect(adminWeekInput("2026-12-14").parse({ exclude: ["1"] }).exclude).toBe(false);
  expect(authInput().parse(auth)).toEqual({ ...auth, email: "zen@example.test" });
  expect(stockEditInput().parse(stock)).toEqual({ sku: code, available: 10, held: 3, next: 0 });
  expect(sellerInventoryInput().parse({ sku: code, page: "999" })).toEqual({ sku: code, page: 0 });
  expect(sellerReceiptInput().parse({ receipt: " #O1 " })).toEqual({ receipt: "O1" });
  expect(photoUploadInput().parse({ file: png, language: "fr" }).language).toBe("vi");
});
