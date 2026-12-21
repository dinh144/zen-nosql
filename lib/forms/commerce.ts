import { z } from "zod";
import { count, int32Max, message, sku, trimmedText, type FormLocale } from "./fields.ts";

export const authErrors = {
  email: ["Nhập địa chỉ email hợp lệ.", "Enter a valid email address."],
  password: ["Mật khẩu phải có từ 10 đến 128 ký tự.", "Use 10 to 128 characters for your password."],
  confirmation: ["Hai mật khẩu không khớp. Hãy nhập lại.", "The passwords do not match. Try again."],
  registered: ["Email này đã được đăng ký. Hãy chuyển sang đăng nhập.", "This email is already registered. Switch to sign in."],
  credentials: ["Email hoặc mật khẩu không đúng.", "Incorrect email or password."],
} as const;
export type AuthError = keyof typeof authErrors;

export function authInput(locale: FormLocale = "vi") {
  const error = message(locale, "Kiểm tra lại email và mật khẩu.", "Check your email and password.");
  return z.object({
    email: z.string({ error }).trim().toLowerCase().max(254, { error })
      .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, { error }),
    password: z.string({ error }).min(10, { error }).max(128, { error }),
    mode: z.enum(["login", "register"], { error }),
  }, { error });
}

export function cartLineInput(locale: FormLocale = "vi") {
  const error = message(locale, "Chưa cập nhật được món này. Kiểm tra số lượng còn bán và số lượng đã nhập.",
    "Couldn’t update this item. Check the available stock and quantity.");
  const line = { sku: sku(error), revision: z.string({ error }) };
  return z.discriminatedUnion("action", [
    z.object({ ...line, action: z.literal("update"), qty: count(1, error) }),
    z.object({ ...line, action: z.literal("remove") }),
  ], { error });
}

export function requoteInput(locale: FormLocale = "vi") {
  const error = message(locale, "Số lượng hoặc mã sản phẩm không hợp lệ.", "Invalid quantity or SKU.");
  return z.object({ sku: sku(error), revision: z.string({ error }), quantity: count(0, error) }, { error });
}

export function reserveInput(locale: FormLocale = "vi") {
  const error = message(locale, "Giỏ hàng, giá hoặc số lượng có thể đã thay đổi. Kiểm tra lại trước khi đặt hàng.",
    "Your cart, prices or stock may have changed. Review them before trying again.");
  return z.object({ revision: z.string({ error }).regex(/^[-a-f0-9]{36}$/, { error }) }, { error });
}

export function releaseInput(locale: FormLocale = "vi") {
  const error = message(locale, "Chưa thể hoàn tất. Hãy kiểm tra lại trạng thái đơn hàng.",
    "Couldn’t complete the request. Check the current order status.");
  return z.object({ id: z.string({ error }) }, { error });
}

export function buyerReceiptInput(locale: FormLocale = "vi") {
  const error = message(locale, "Mã đơn không hợp lệ.", "Invalid receipt ID.");
  return z.string({ error }).regex(/^(?:O\d{1,12}|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/, { error });
}

export function addSetInput(locale: FormLocale = "vi") {
  const error = message(locale, "Bộ sản phẩm không hợp lệ.", "Invalid set.");
  return z.array(z.object({ sku: sku(error), price: z.int({ error }) }, { error }), { error })
    .min(1, { error }).max(8, { error });
}

export function stockEditInput(locale: FormLocale = "vi") {
  const error = message(locale, "Nhập số nguyên mới từ 0 trở lên.", "Enter a different whole number of zero or more.");
  const stockCount = count(0, error).transform(Number);
  return z.object({ sku: sku(error), available: stockCount, held: stockCount, next: stockCount }, { error })
    .refine(({ available, held, next }) => available !== next && Math.max(available, next) + held <= int32Max,
      { error, path: ["next"] });
}

function productFields(locale: FormLocale) {
  return {
    name: trimmedText(80, message(locale, "Nhập tên sản phẩm, tối đa 80 ký tự.", "Enter a product name of up to 80 characters.")),
    price: count(1, message(locale, "Nhập giá là số nguyên từ 1 ₫.", "Enter a whole price of at least 1 ₫.")).transform(Number),
  };
}

export function productCreateInput(locale: FormLocale = "vi") {
  return z.object({
    ...productFields(locale),
    style: z.string({ error: message(locale, "Chọn mẫu sản phẩm.", "Choose a product style.") }),
    available: count(0, message(locale, "Nhập số lượng nguyên từ 0 trở lên.", "Enter a whole quantity of zero or more.")).transform(Number),
  });
}

export function productEditInput(locale: FormLocale = "vi") {
  return z.object({ ...productFields(locale), sku: sku(message(locale, "Mã sản phẩm không hợp lệ.", "Invalid SKU.")) });
}
