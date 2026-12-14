export const stateNames = {
  held: ["Đã giữ hàng", "Reserved"],
  cancelled: ["Đã hủy", "Cancelled"],
  expired: ["Hết hạn giữ hàng", "Reservation expired"],
  paid: ["Đã thanh toán", "Paid"],
  shipped: ["Đã gửi hàng", "Shipped"],
};

export function localTime(date: Date, en: boolean) {
  return date.toLocaleString(en ? "en-GB" : "vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: en ? "short" : "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  }) + " (UTC+7)";
}
