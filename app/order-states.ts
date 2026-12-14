export const stateNames = {
  held: ["Đã giữ hàng", "Reserved"],
  cancelled: ["Đã hủy", "Cancelled"],
  expired: ["Đã hết hạn giữ hàng", "Reservation expired"],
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
  "Chưa thanh toán. Khi hết hạn giữ hàng, hệ thống tự động trả các món chưa thanh toán về kho.",
  "Payment pending. Unpaid items automatically return to stock when the reservation expires.",
];
export const stripeNotice = [
  "Trang thanh toán thử của Stripe dùng tiếng Anh. Không thu tiền thật. Sau khi thanh toán, bạn sẽ trở về zen để xem đơn hàng.",
  "Stripe test checkout opens in English. You won’t be charged. After payment, you’ll return to your order on zen.",
];

export const stripeWait = [
  "Chỉ có thể bắt đầu thanh toán qua Stripe khi thời gian giữ hàng còn ít nhất 31 phút. Khi hết hạn, hãy tải lại đơn hàng để kiểm tra kết quả thanh toán.",
  "You need at least 31 minutes left on your reservation to start a new Stripe checkout. Reload this order after the reservation expires to check your payment.",
];
export const stripeReopen = ["Mở lại Stripe", "Reopen Stripe"];
