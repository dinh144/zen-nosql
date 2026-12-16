# Vấn đáp bảo vệ đồ án NoSQL · Nhóm 14

**13:00, thứ Hai 21/12/2026 · Phòng A104 · 126CPQH02**

**Nguyễn Hữu Định và Nguyễn Minh Tuệ**

**Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)**

Các vị trí mã nguồn dưới đây trỏ tới bản sản phẩm `f777ecd`.

| Câu hỏi | Trả lời ngắn | Mở mã |
| --- | --- | --- |
| Vì sao chọn MongoDB? | Mỗi sản phẩm được đọc cùng ảnh, thuộc tính và biến thể. BSON hỗ trợ nhúng các dữ liệu đó; Search nằm cạnh danh mục, còn replica set hỗ trợ giao dịch tồn kho. SQL vẫn là phương án phù hợp nếu cần nhiều phép nối tùy ý hoặc khóa ngoại được DB bảo đảm. | `lib/schema.ts:39`, `lib/search.ts:9`, `lib/checkout.ts:51` |
| Tại sao không nhúng tồn kho và người bán? | Tồn cập nhật theo SKU với nhịp khác mô tả sản phẩm; nhiều sản phẩm dùng chung hồ sơ một cửa hàng. Đơn lại nhúng ảnh chụp dòng hàng để lưu giá lúc đặt. | `lib/schema.ts:20`, `lib/schema.ts:39`, `lib/schema.ts:65` |
| Có schema không? | Có chín collection được kiểm tra strict. `pnpm schema` tạo collection hoặc dùng `collMod`; validator kiểm kiểu, trường bắt buộc, cấu trúc mảng và thuộc tính theo danh mục. | `lib/schema.ts:33`, `lib/schema.ts:116` |
| Unique multikey có bảo đảm gì? | SKU không trùng giữa hai document sản phẩm. Unique multikey không tự chặn hai giá trị lặp trong cùng một document; đừng nhầm phạm vi. | `lib/schema.ts:126`, `lib/checkout.ts:59` |
| Vì sao dùng con trỏ? | Truy vấn đã lọc theo `lines.seller`, sắp xếp giảm dần theo `created` rồi `_id`. Cặp khóa phân giải ngày trùng nhau; dùng mốc cuối trang và lấy thêm một dòng để phát hiện trang tiếp. | `lib/schema.ts:130`, `lib/seller-orders.ts:29` |
| Người bán có thấy cả đơn của cửa hàng khác không? | Không. Ngoài lọc đơn có dòng của họ, phép chiếu chỉ trả các dòng của chính người bán; không trả thông tin người mua. | `lib/seller-orders.ts:6` |
| Hai nhánh tìm kiếm làm gì? | `words` dùng danh mục và mô tả; `visual` dùng vector 256 chiều, cosine và lọc danh mục. `$rankFusion` kết hợp thứ hạng. Không có vector thì có đường từ khóa; tồn kho và giá phải được kiểm lại. | `lib/catalogue-indexes.ts:4`, `lib/search.ts:9`, `lib/search.ts:187` |
| Hỏi đáp có bịa giá không? | Lấy ứng viên theo danh mục, đối chiếu kho và hiển thị dữ liệu trích dẫn từ DB. Khi thiếu bằng chứng, trả thông báo không đủ thông tin. | `lib/assistant/qa.ts:11` |
| Hai tab cùng sửa giỏ thì sao? | Khi sửa báo giá, bộ lọc phải khớp cả buyer và `revision`; lần ghi thành công đổi revision. Xác nhận lại cùng revision trả đơn đã có thay vì giữ lần nữa. | `lib/purchases.ts:67`, `lib/checkout.ts:51` |
| Vì sao phải dùng transaction? | Cập nhật tồn từng SKU và ghi đơn phải cùng thành công. Điều kiện `available >= qty` chặn giữ quá số lượng; khi hủy hoặc hết hạn, lượng giữ được trả lại trong transaction. | `lib/checkout.ts:46`, `lib/checkout.ts:86` |
| TTL cho đơn hay phiên? Có change stream không? | Không. TTL chỉ dọn cache `studioIntents`; hạn phiên do truy vấn xác thực kiểm tra. Đơn giữ 45 phút và cần đối soát, đổi trạng thái và trả tồn kho thay vì xóa. Ứng dụng dùng lịch quét và webhook, không đăng ký change stream. | `lib/schema.ts:141`, `lib/set-intent-provider.ts:18`, `lib/auth.ts:11`, `instrumentation.ts:4`, `lib/expire-holds.ts:6` |
| Tại sao admin không đếm lặp đơn nhiều dòng? | `$match` giới hạn cửa sổ bảy ngày Việt Nam. `$facet` để nhánh ngày đếm theo đơn; chỉ nhánh cửa hàng và SKU mới dùng `$unwind`. Đơn đang giữ không tính vào doanh thu đã thanh toán. | `lib/reports.ts:28`, `lib/reports.ts:44` |
| Có thể kết luận fusion tốt hơn từ bảng đo không? | Chưa. Cả bốn phương án đạt 11/12 trong top 3 trên bộ đo lưu trước đây; thời gian không tính embedding và tra kho. Cần mẫu lớn hơn và nhiều truy vấn khó. | `docs/mongodb.md:100` |

## Trình diễn trong mười phút

1. Mở Studio và một document `products` đã chiếu bỏ trường không cần. Chỉ các biến thể nhúng và SKU tham chiếu tới kho.
2. Tải ảnh mẫu, kiểm tra nhãn, ghim một món và đổi ngân sách. Trình bày đề xuất trước và sau, rồi xác nhận.
3. Chỉ hai chỉ mục tìm kiếm và câu trả lời có trích dẫn. Nếu dùng số đo explain trên slide, nói rõ đó là lần đo lịch sử có ghi trong `docs/mongodb.md`.
4. Dùng môi trường demo riêng để giữ và nhả một SKU. Minh họa `available`/`held` trước và sau. Nếu mở Stripe, chỉ dùng chế độ thử, không dùng thông tin cá nhân hoặc phương thức thanh toán thật.
5. Đổi sang hai hồ sơ trình duyệt đã chuẩn bị cho seller và admin; chỉ phạm vi người bán, con trỏ và báo cáo theo ngày.

## Dự phòng khi mất mạng hoặc nhà cung cấp lỗi

Demo chính dùng cấu hình live của người trình bày. Dự phòng phải chuẩn bị **trước buổi bảo vệ** trên máy cục bộ có Node, Chromium, MongoDB replica set và mongot. Dùng `goc_e2e` trên một replica set riêng chỉ lắng nghe loopback; không sao chép hoặc kết nối `goc`. Cấu hình `MONGODB_URI` cục bộ trong môi trường riêng, chạy `MONGODB_DB=goc_e2e pnpm schema` và `MONGODB_DB=goc_e2e pnpm seed`, rồi `pnpm build`. Không nạp API key nhà cung cấp, ADC hay cấu hình Stripe thật.

```sh
ZEN_TEST_USE_SEEDED_DB=1 ZEN_E2E_FIXTURE_HAIKU=1 \
ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 ZEN_CATALOGUE_QA=1 \
pnpm e2e --headed e2e/buyer-handoff.spec.ts
```

Playwright lo khởi động hai máy chủ nội bộ và kích hoạt fixture. `tests/setup-database.ts:38` dùng dữ liệu đã seed trực tiếp với cờ trên, nhưng vẫn đợi `words` và `visual` báo READY. `playwright.config.ts:8` bật bộ chặn mạng và cấu hình Stripe giả lập. Fixture kiểm tra kịch bản xác định trước, không chứng minh chất lượng AI live. Nếu mongot không sẵn sàng, trình bày bộ mẫu và sơ đồ/ảnh lưu, không tuyên bố vừa chạy luồng AI.
