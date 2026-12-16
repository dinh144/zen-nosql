---
lang: vi-VN
title: Hướng dẫn sử dụng zen
---

## Chạy cục bộ

1. Giải nén mã nguồn `f777ecd`. Chuẩn bị Node.js 26.15.0, pnpm 12.26.0, MongoDB replica set và mongot; chạy `pnpm install --frozen-lockfile`.
2. Đặt `MONGODB_URI` và `MONGODB_DB` trong `.env` riêng, trỏ vào database demo mới. Chạy `pnpm schema`, rồi `pnpm seed`.
3. Cấu hình Vertex ADC, chạy `pnpm index` và đợi `words` cùng `visual` báo READY. Tính năng đọc ảnh và trợ lý cần cấu hình Claude.
4. Chạy `pnpm build` rồi `pnpm start`. Mở `http://localhost:3000`. Dùng nhánh dự phòng cục bộ có fixture như trong `docs/qa-prep.vi.md` của bộ tài liệu cập nhật nếu không có dịch vụ AI.

## Tài khoản và luồng demo

**Tài khoản người mua mẫu:** `u21@zen.example`. Hỏi nhóm trình bày để được cấp quyền demo. Thông tin đăng nhập của người bán và quản trị chỉ cấp riêng, không đính kèm. Dữ liệu xuất không chứa mật khẩu hoặc phiên đăng nhập.

- **Khách vãng lai:** thử bộ mẫu và thay đổi ngân sách.
- **Khách hàng:** đăng nhập, tải ảnh bàn, sửa nhãn, phối bộ và đặt giữ. Nếu bật trợ lý danh mục, xem các sản phẩm được trích dẫn.
- **Người bán:** xem danh mục, số lượng còn và dòng bán của mình.
- **Admin:** xem đơn, doanh thu và chi phí AI theo ngày.

Thanh toán trong demo chỉ dùng Stripe test mode. Quy trình cài đặt chi tiết nằm trong `docs/mongodb.md` và `docs/deploy.md`.
