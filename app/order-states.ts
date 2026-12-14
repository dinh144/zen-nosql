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

export const orderPaid = ["Đã thanh toán đơn hàng", "Order paid"];
export const holdNotice = [
  "Chưa thanh toán. Hết hạn, hệ thống tự động trả hàng về kho.",
  "Payment pending. When the hold expires, unpaid items automatically return to stock.",
];
export const stripeNotice = [
  "Trang thanh toán thử Stripe dùng tiếng Anh. Không thu tiền thật. Sau khi thanh toán, bạn sẽ trở về zen để xem đơn hàng.",
  "Stripe test checkout opens in English. You won’t be charged. After payment, you’ll return to your order on zen.",
];
