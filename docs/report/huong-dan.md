---
lang: vi-VN
title: Hướng dẫn sử dụng zen
---

## Chạy cục bộ

1. Chuẩn bị Node.js 26.15.0, pnpm, MongoDB replica set và mongot. Giữ thông tin kết nối trong cấu hình cục bộ.
2. Chạy `pnpm schema`, rồi `pnpm seed` trên database mới.
3. Cấu hình Vertex ADC, chạy `pnpm index` và đợi `words` cùng `visual` báo READY. Tính năng đọc ảnh và trợ lý cần cấu hình Claude.
4. Chạy `pnpm build` rồi `pnpm start`. Truy cập http://localhost:3000. URL triển khai: …………………………

## Tài khoản và luồng demo

**Buyer demo login** — `u21@zen.example`. Ask the presenters for the current buyer password. They provide seller and administrator credentials privately to the teacher. The submitted database contains no passwords or sessions.

- **Khách vãng lai:** thử bộ mẫu và thay đổi ngân sách.
- **Khách hàng:** đăng nhập, tải ảnh bàn, sửa nhãn, phối bộ và đặt giữ. Nếu bật trợ lý danh mục, xem các sản phẩm được trích dẫn.
- **Người bán:** xem danh mục, số lượng còn và dòng bán của mình.
- **Admin:** xem đơn, doanh thu và chi phí AI theo ngày.

Thanh toán trong demo chỉ dùng Stripe test mode. Quy trình cài đặt chi tiết nằm trong `docs/mongodb.md` và `docs/deploy.md`.
