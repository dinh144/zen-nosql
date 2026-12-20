# zen · Kịch bản demo 10 phút

**Thông điệp:** Ảnh → nhãn → đề xuất trong ngân sách → SKU có giá và tồn kiểm được → giữ hàng → người bán và quản trị nhìn đúng phần dữ liệu của mình.

**Bản đối chiếu `ce50165`.** Khi chưa đăng nhập, `/` mở trang giới thiệu. Chọn **Thử bàn mẫu** để xem Studio hoặc **Đăng nhập** để vào đúng vai. Không bấm **Tạo tài khoản** trong buổi demo. Sau khi đăng nhập, người mua vào Studio; người bán vào Kho hàng; quản trị viên vào Tổng quan zen.

## Chuẩn bị trước giờ · ba cửa sổ, không dùng chung hồ sơ

Địa chỉ: `https://52.74.10.31.sslip.io`. Từ `/`, bấm **Đăng nhập** → **Email** / **Mật khẩu** → **Đăng nhập** ngoài màn chiếu. Dùng email seed đầy đủ theo mã vai, không dùng alias `seller`/`admin`. Mật khẩu do chủ demo giữ riêng. Không đăng nhập cùng tài khoản ở cửa sổ/hồ sơ khác: lần mới có thể vô hiệu hóa lần cũ. Dùng các tab trong đúng hồ sơ và `lang=vi`; ghim thứ tự 1–2–3 để đổi nhanh.

| Cửa sổ | Tab chuẩn bị |
| --- | --- |
| 1 · Người mua `u21` | `/?lang=vi`, `/catalogue?lang=vi`, `/catalogue?category=mouse&lang=vi`, `/orders?lang=vi`. Chuẩn bị một cảnh đã phối có đèn, chưa ghim hết và có dư ngân sách trong chính phiên này; kiểm giỏ trống và **Hỏi zen** hiện. Chuẩn bị ảnh bàn mẫu được duyệt `desk-10922370.jpg` và ảnh repo `public/item-0.webp`. |
| 2 · Người bán `u1` | `/seller/orders?lang=vi`, `/seller/inventory?lang=vi`. Để trang đơn mở từ đầu; kiểm vùng **Cập nhật đơn hàng trực tiếp** và **Đang theo dõi đơn hàng** nếu đã kết nối. |
| 3 · Quản trị `u0` | `/admin?lang=vi`, `/admin?lang=vi#mongodb-evidence`. Để tab báo cáo mở từ đầu nếu muốn cho thấy luồng đơn mới. |

Chuẩn bị ảnh/video đã loại dữ liệu riêng. Trước giờ, bật MongoDB và mongot cục bộ, kiểm tra dữ liệu mẫu trong `goc_e2e` và `.env` trỏ về máy này. Từ gốc repo chạy `pnpm demo:local`. Lệnh chờ khóa, kiểm tra dữ liệu rồi biên dịch; đợi `Ready` và mở `http://127.0.0.1:4420/` trong ba hồ sơ riêng. Không dùng lại phiên AWS. Đăng ký người mua thử hoặc dùng tài khoản cục bộ; đăng nhập người bán và quản trị bằng mật khẩu mẫu riêng đã chuẩn bị. Nhấn `Ctrl+C` để dừng, không xóa dữ liệu.

## Điều khiển đồng hồ

Mốc dự phòng trong `zen-demo.mp4`: **0:17** tải ảnh và chỉnh bộ, **1:23** Hỏi zen, **2:02** tìm bằng ảnh, **2:25** đơn giữ, **2:48** số tiền Stripe thử, **4:06** người bán, **4:29** quản trị. Các cảnh thao tác quay trên AWS. Đoạn giải thích MongoDB **3:00–4:06** và phép đo Q1 dùng dữ liệu cục bộ; không gọi đó là đo tốc độ trên AWS.

**0:00–1:50 · 1 / Từ ảnh đến bộ.** Bấm **Tải ảnh của bạn** → `desk-10922370.jpg`. Chỉ **Đang gửi và phân tích ảnh…**, kiểm tra các vùng và nhãn, rồi bấm **Lưu và phối** → **Đang xử lý nhãn…**. W2 thấy bốn món; số món tùy kết quả. Chọn một số trên ảnh, bấm **Ghim …** rồi kéo **Ngân sách** một đoạn vẫn đủ mua; chỉ ghim và tổng. Nếu ảnh hoặc phối chưa xong sau khoảng 30 giây chờ mỗi bước, dùng cảnh đã chuẩn bị và ảnh W2, không tải lại nhiều lần. Ảnh Studio tối đa 5 MB, đừng nhầm với tìm ảnh danh mục.

**1:50–3:10 · 1 / Chỉnh bộ bằng lời.** Trên cảnh đã chuẩn bị có đèn và đủ ngân sách, nhập **Nhờ zen chỉnh bộ sản phẩm**: “Thêm một đèn bàn nữa, giữ đèn hiện tại, tổng ngân sách dưới 7 triệu đồng.” → **Xem đề xuất**. Chỉ đèn cũ còn nguyên, đèn mới và tổng dự kiến; nếu đúng ý bấm **Áp dụng thay đổi**, sau đó **Hoàn tác** và kiểm bộ ban đầu trở lại. W2 ghi nhận 4 → 5 → 4, đèn thêm `G1140`; đó không phải cam kết cho cảnh khác. Nếu không có đề xuất hợp lệ, giải thích giới hạn rồi chuyển; không mở giỏ để tìm ô lệnh này.

**3:10–4:10 · 1 / Tìm sản phẩm bằng ảnh.** Trong danh mục, tới **Tìm bằng ảnh** → bấm **Chọn ảnh** → `public/item-0.webp` (tối đa 512 KB) → **Loại sản phẩm (không bắt buộc)** để **Tất cả** → bấm **Tìm bằng ảnh**. Chỉ tên, SKU, giá và còn hay hết hàng; W2 thấy `G0` (Nấm) đứng đầu cho ảnh này. Nếu còn giờ, chọn lại tệp nếu cần, đổi loại thành **Đèn bàn** và bấm lại; không khẳng định thứ hạng sẽ giữ nguyên. Đây là tìm mặt hàng, không phải nhận dạng nhiều món trong Studio. Nếu ảnh lỗi, dùng ảnh W2 rồi đổi tab.

**4:10–5:30 · 1 / Hỏi và thêm đúng thẻ.** Sang tab Chuột → **Hỏi zen** → **Câu hỏi**: “Chuột nào rẻ nhất và còn hàng không?” → **Gửi câu hỏi**. Chỉ **Tìm giá thấp nhất** và **Chọn sản phẩm** nếu hiện, sau đó giá, tồn và thẻ có liên kết. W3 có năm lựa chọn 120.000 ₫, gồm `G1444`; không đọc số cũ nếu màn hình khác. Bấm **Thêm vào giỏ** một lần đúng thẻ `G1444` còn bán, chờ **Đã thêm vào giỏ hàng**, `Esc` → biểu tượng **Giỏ hàng**. Nếu câu trả lời chậm hoặc không có thẻ hợp lệ, cắt cả bước thanh toán và dùng ảnh W2. Nếu được hỏi về nguồn, lần kiểm tra W3 với chuột và đèn giữ cả hai liên kết `G1444` và `G1060` qua hai đợt kết quả.

**5:30–6:55 · 1 / Giỏ → Stripe thử.** Chỉ một dòng `G1444`, số lượng 1, **Tổng cộng**. Khi chủ demo xác nhận giỏ đúng, bấm **Thanh toán thử** đúng một lần. So số tiền trên `checkout.stripe.com` với giỏ (W2: 120.000 ₫). Mặc định dừng ở đó; W2 không nhập thẻ và không kiểm thanh toán hay webhook. Chỉ chủ demo tự nhập thẻ test `4242…` nếu muốn hoàn tất trong Stripe test; không dùng dữ liệu thật, không chiếu dữ liệu điền. Sang tab **Đơn hàng** nếu cần và chỉ trạng thái đơn mới: **Đã giữ hàng** chưa phải trả tiền; chỉ nói đã thanh toán khi zen hiện **Đã thanh toán đơn hàng**. Nếu không rõ đang ở test, nếu nút là **Giữ hàng ngay**, hoặc nếu trạng thái chưa xác nhận, dừng và dùng ảnh W2. Không tạo đơn lần hai để chữa lỗi.

**6:55–7:55 · 2 / Người bán.** Tại **Đơn của cửa hàng**, nếu có sự kiện ở **Cập nhật đơn hàng trực tiếp** thì đối chiếu mã rút gọn và trạng thái, không tải lại trước khi chỉ sự kiện. Không hứa `u1` thấy giao dịch: chỉ cửa hàng có dòng hàng tương ứng mới nhận sự kiện. Nếu không hiện, bấm **Đơn cũ hơn**, chỉ các dòng của cửa hàng và **Tạm tính** của họ. Sang **Kho hàng**, mở một SKU hiện có và chỉ số tồn; **Trang sau** nếu cần. Không lưu kho, không có mục tạo sản phẩm hay tải ảnh sản phẩm.

**7:55–8:45 · 3 / Quản trị — báo cáo.** Chỉ bảy ngày theo ngày đặt (UTC+7) với **Xem bảng số liệu theo ngày**. Nếu cần minh họa bộ lọc, đổi **Loại đơn thanh toán thử qua Stripe khỏi doanh thu** rồi bấm **Xem tuần**; bộ lọc không xóa đơn. Chỉ đơn giữ không phải doanh thu đã thanh toán. Đừng dùng chỉ tiêu tuần làm bằng chứng cho một giao dịch vừa xảy ra.

**8:45–10:00 · 3 / Quản trị — tìm kiếm.** **Đến phần kiểm chứng MongoDB** → **So sánh thứ hạng** → **Chuột than chì** (điền “than chì, cầm kiểu vuốt”) → **So sánh trực tiếp**. Chỉ **Chỉ từ khóa**, `$rankFusion`, `$scoreFusion`; phân biệt thứ hạng với **Điểm gốc**. Đọc **Lần chạy này** ở từng cột: Voyage có thể đóng góp, chạy nhưng không có đóng góp được ghi nhận, không chạy hoặc phải thử lại không dùng Voyage. Trường hợp cuối vẫn có thể kết hợp từ khóa với Vertex. Nếu cả hai cột kết hợp không có kết quả, chỉ đường từ khóa hoặc ảnh W2. Nếu còn giờ, chỉ **Đo kiểm lượng tử hóa véc-tơ** và nói “đây là 50 truy vấn cục bộ ngày 20/12/2026, không phải chỉ số của site”. Chốt: “Tìm kiếm đề xuất ứng viên; giao dịch MongoDB mới giữ tồn khi đặt hàng.”

## Điểm dừng và phương án dự phòng

- Không bấm **Hủy giữ hàng**, **Mở lại Stripe**, lưu tồn kho hoặc **Thử giữ đồng thời** trên site trong kịch bản này. Nếu được hỏi về hoàn tác và tranh chấp, dùng ảnh W2 `20-admin-mongodb-evidence.png`, `27-admin-last-unit-race.png` hoặc minh họa trên bản cục bộ đã diễn tập, không thử lặp trên site.
- Ảnh W2 sẵn để chuyển theo đoạn: `11-studio-upload-progress.png`, `13-studio-matched.png`, `25-studio-second-lamp-preview.png`, `06-image-item-all.png`, `05-chat-answer-1.png`, `08-stripe-amount-only.png`, `09-order-after-checkout.png`, `18-seller-orders-next.png`, `19-admin-report-today.png`, `21-admin-ranking-comparison.png`. Gọi đúng là bằng chứng trực tuyến W2, không giả là thao tác vừa chạy.
- Mất mạng/site hoặc cả ba vai lỗi: nếu đã mở bản cục bộ, cho xem `/catalogue?category=mouse`, `/seller/inventory`, `/seller/orders`, rồi vào `/admin` bấm **Chạy kiểm tra** để thấy `$rankFusion` với véc-tơ đã lưu của G4. Dùng bản ghi AWS cho Hỏi zen, tìm bằng ảnh và số tiền trên Stripe thử. Không trình bày đó là giao dịch đã thanh toán hoặc bằng chứng Voyage chạy trên AWS.
- Nếu mở lại cảnh đã lưu, bấm **Lưu và phối** và đợi thanh ngân sách hiện trước khi nhập yêu cầu thêm đèn. Sau khi chuyển từ chat sang giỏ, đợi ảnh thu nhỏ tải xong. Ngày 21/12/2026, W6 trực tuyến ghi nhận cả lần có đóng góp của Voyage lẫn lần thử lại không dùng Voyage cho cùng một ví dụ. Không đọc dấu gạch thành điểm số. Không trình diễn tìm kiếm nhiều chế độ cho khách, tạo sản phẩm mới của người bán hoặc lệnh tự do trong giỏ; đó chưa phải tính năng đã giao.
