---
lang: vi-VN
title: Hướng dẫn sử dụng zen
---

## Chạy cục bộ

1. Chuẩn bị Node.js 26.15.0, pnpm, MongoDB replica set và mongot. Giữ thông tin kết nối trong cấu hình cục bộ.
2. Chạy `pnpm schema`, rồi `pnpm seed` trên database mới. Nếu cần tài khoản mẫu, đặt riêng `SEED_PASSWORD` trước lần seed đầu tiên.
3. Cấu hình Vertex ADC, chạy `pnpm index` và đợi `words` cùng `visual` báo READY. Tính năng đọc ảnh và trợ lý cần cấu hình Claude.
4. Chạy `pnpm build` rồi `pnpm start`. Truy cập http://localhost:3000. URL triển khai: …………………………

## Tài khoản và luồng demo

| Vai trò | Tài khoản seed |
|---|---|
| Admin | u0@zen.example |
| Người bán | u1@zen.example đến u20@zen.example |
| Người mua | u21@zen.example |

Mật khẩu demo do người chạy tự đặt. Bản xuất dữ liệu nộp bài không chứa mật khẩu hoặc phiên đăng nhập. Muốn thử đăng nhập bằng các tài khoản mẫu, seed một database mới với mật khẩu do mình chọn.

- **Khách vãng lai:** thử bộ mẫu và thay đổi ngân sách.
- **Khách hàng:** đăng nhập, tải ảnh bàn, sửa nhãn, phối bộ và đặt giữ. Nếu bật trợ lý danh mục, xem các sản phẩm được trích dẫn.
- **Người bán:** xem danh mục, số lượng còn và dòng bán của mình.
- **Admin:** xem đơn, doanh thu và chi phí AI theo ngày.

Thanh toán trong demo chỉ dùng Stripe test mode. Quy trình cài đặt chi tiết nằm trong `docs/mongodb.md` và `docs/deploy.md`.
