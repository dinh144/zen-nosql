# zen · Kịch bản demo 5 phút

**Mục tiêu:** Từ ảnh và ngân sách đến sản phẩm có căn cứ, rồi cho thấy cùng một quy trình từ phía người bán và quản trị. Dùng đồng hồ đếm lên; hết mốc thì chuyển vai, không chờ thêm.

**Bản đối chiếu `ce50165`.** Khi chưa đăng nhập, `/` mở trang giới thiệu. Chọn **Thử bàn mẫu** để xem Studio hoặc **Đăng nhập** để vào đúng vai. Không bấm **Tạo tài khoản** trong buổi demo. Sau khi đăng nhập, người mua vào Studio; người bán vào Kho hàng; quản trị viên vào Tổng quan zen.

## Trước khi chiếu · ba cửa sổ, ba hồ sơ trình duyệt riêng

Mốc triển khai: `https://52.74.10.31.sslip.io`. Các đường dẫn dưới đây tính từ mốc này; `lang=vi` bật tiếng Việt. Đăng nhập ngoài màn chiếu từ `/`: **Đăng nhập** → **Email** / **Mật khẩu** → **Đăng nhập**. Dùng email seed đầy đủ ứng với mã dưới đây và mật khẩu do chủ demo giữ; không dùng tên vai làm alias, không chiếu thông tin đăng nhập. Mỗi tài khoản chỉ đăng nhập một lần: các tab trong cùng hồ sơ dùng chung phiên; đăng nhập lại ở nơi khác có thể làm phiên cũ mất hiệu lực.

| Cửa sổ | Mở sẵn | Kiểm tra trước giờ |
| --- | --- | --- |
| 1 · Người mua `u21` | `/?lang=vi` (Studio ảnh mẫu), `/catalogue?category=mouse&lang=vi`, `/orders?lang=vi` | Có **Hỏi zen**, giỏ trống; không tự xóa giỏ có sẵn trên màn chiếu. |
| 2 · Người bán `u1` | `/seller/orders?lang=vi` | Thấy **Đơn của cửa hàng**; chuẩn bị lối sang **Kho hàng**. |
| 3 · Quản trị `u0` | `/admin?lang=vi` | Thấy báo cáo và **Đến phần kiểm chứng MongoDB**; không có màn đăng nhập. |

## Bấm và nói

Nếu cần chuyển sang `zen-demo.mp4`, nói rõ đây là bản ghi trên AWS: Hỏi zen từ **1:23**, tìm bằng ảnh **2:02**, đơn giữ **2:25**, số tiền Stripe thử **2:48**. Đoạn MongoDB từ **3:00** dùng dữ liệu cục bộ; quay lại trang người bán ở **4:06** và quản trị ở **4:29**.

**0:00–0:35 · 1 / Studio.** Chỉ ảnh mẫu và các số trên ảnh. Bấm một số **một lần** để ghim món. Chỉ vào nút **Bỏ ghim …** nhưng đừng bấm, rồi kéo **Ngân sách** trong khoảng còn đủ tiền. Chỉ món vẫn được ghim và tổng hiện tại. Nói: “zen đề xuất theo từng vùng trong ảnh và giữ món em đã chọn khi tính lại trong ngân sách.” Với ảnh tự tải lên, số chỉ chọn vùng, sau đó mới bấm **Ghim …**. Không tải ảnh mới ở bản 5 phút.

**0:35–1:50 · 1 / Danh mục Chuột.** Chọn tab đã mở → **Hỏi zen** → nhập vào **Câu hỏi**: “Chuột nào rẻ nhất và còn hàng không?” → **Gửi câu hỏi**. Chỉ các bước **Tìm giá thấp nhất** và **Chọn sản phẩm** nếu hiện, rồi chỉ mã, giá và thẻ có thể mở. W2 thấy năm lựa chọn đồng giá 120.000 ₫, gồm `G1444`; đọc số đang hiện, không hứa số thẻ hay giá cố định. Nếu `G1444` còn bán, bấm **Thêm vào giỏ** đúng thẻ đó một lần. Chờ **Đã thêm vào giỏ hàng**; đóng khung bằng `Esc` → biểu tượng **Giỏ hàng**. Nếu không có thẻ phù hợp hoặc trễ mốc, dùng ảnh W2; bỏ thao tác đặt đơn.

**1:50–2:50 · 1 / Giỏ và Stripe.** Kiểm **Tổng cộng**, một dòng `G1444`, số lượng 1 và giá hiện tại. Chỉ khi đúng giỏ và đã được chủ demo xác nhận, bấm **Thanh toán thử** một lần. So số tiền trên `checkout.stripe.com` với giỏ; ở W2 là 120.000 ₫. Kiểm đơn trong tab **Đơn hàng** nếu cần; **Đã giữ hàng** chỉ là giữ tồn, không phải đã thanh toán. Mặc định dừng ở số tiền. Chỉ chủ demo tự nhập thẻ test `4242…` nếu chủ demo muốn hoàn tất trong Stripe test; không ai khác nhập, không dùng thẻ thật, không chiếu dữ liệu điền. Chỉ gọi là đã thanh toán khi zen xác nhận **Đã thanh toán đơn hàng**. Nếu thấy **Giữ hàng ngay** hoặc không chắc là Stripe test, không bấm để thay cho thanh toán; chuyển cửa sổ 2.

**2:50–3:30 · 2 / Người bán.** Trong **Đơn của cửa hàng**, bấm **Đơn cũ hơn** nếu có và chỉ các dòng cùng tạm tính của cửa hàng. Nói: “Trạng thái là của cả đơn, nhưng cửa hàng chỉ nhận dòng và tiền của mình. Trang sau dùng con trỏ.” Không hứa `u1` sẽ thấy đơn vừa tạo: cửa hàng phải sở hữu món trong đơn. Nếu không có trang sau, sang **Kho hàng**, mở một dòng sản phẩm chỉ để xem, không lưu.

**3:30–5:00 · 3 / Quản trị.** Bấm **Xem bảng số liệu theo ngày** và chỉ bảy ngày theo UTC+7. Sau đó **Đến phần kiểm chứng MongoDB** → tới **So sánh thứ hạng** → **Chuột than chì** (điền “than chì, cầm kiểu vuốt”) → **So sánh trực tiếp**. Chỉ **Chỉ từ khóa**, `$rankFusion`, `$scoreFusion`; nói “thứ hạng khác với điểm gốc của từng nhánh”. Đọc **Lần chạy này** ở từng cột kết hợp. Chỉ nói Voyage có đóng góp nếu cột đó xác nhận. Thử lại không dùng Voyage vẫn có thể kết hợp từ khóa với Vertex. Chốt: “Giá và tồn lấy từ danh mục; giữ hàng mới là bước cập nhật kho trong giao dịch.”

## Dừng và chuyển dự phòng

- **Không bấm:** nút thêm giỏ ở Studio; thanh toán lần hai khi chưa biết kết quả; **Hủy giữ hàng**, **Mở lại Stripe**, nút lưu tồn kho, **Chạy kiểm tra** hoặc **Thử giữ đồng thời** trong bản 5 phút. Không tìm bộ chọn kiểu tìm kiếm cho khách, nút tạo sản phẩm của người bán hay ô lệnh trong giỏ: chưa có.
- **Site/phiên lỗi:** dùng ảnh/video đã chuẩn bị hoặc chuyển sang bản cục bộ. Trước giờ, kiểm tra MongoDB và mongot đang chạy, `goc_e2e` đã có dữ liệu mẫu và `.env` trỏ về máy này. Từ gốc repo chạy `pnpm demo:local`, đợi `Ready` rồi mở `http://127.0.0.1:4420/` trong ba hồ sơ riêng. Đăng nhập lại bằng tài khoản cục bộ. Chiếu danh mục chuột, tồn kho người bán và **Chạy kiểm tra** trong quản trị. Dùng video cho Hỏi zen, tìm bằng ảnh và số tiền Stripe thử; không dùng bản ghi này để kết luận Voyage đã đóng góp trong lần chạy hiện tại. Nhấn `Ctrl+C` để dừng.
- **Chat/Stripe/tìm lai lỗi hoặc quá giờ:** cắt đúng đoạn, không bấm lặp; dùng ảnh W2 `04-chat-steps.png`, `05-chat-answer-1.png`, `07-cart-chat-item.png`, `08-stripe-amount-only.png`, `09-order-after-checkout.png`, `18-seller-orders-next.png`, `19-admin-report-today.png`, `21-admin-ranking-comparison.png` theo thứ tự. Nói rõ đó là ảnh lần chạy trực tuyến W2, không phải kết quả vừa chạy; chuẩn bị sẵn bản không lộ dữ liệu riêng.
- **Mốc bằng chứng:** ngày 21/12/2026, trong lần kiểm tra W6 trực tuyến, giá một `G1444` trong giỏ khớp 120.000 ₫ trên Stripe thử; nhóm dừng trước khi nhập thẻ. Cùng một ví dụ tìm chuột, có lần giao diện ghi nhận đóng góp của Voyage, có lần phải thử lại không dùng Voyage.
