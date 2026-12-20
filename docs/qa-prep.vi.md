# zen · Vấn đáp bảo vệ đồ án NoSQL · Nhóm 14

**13:00, thứ Hai 21/12/2026 · Phòng A104 · 126CPQH02**

**Đề tài:** Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js). Thứ tự phụ trách theo phụ lục `docs/report/bao-cao.md:451`. Mã nguồn đối chiếu: `ce50165`. Trả lời phần đầu trước; phần in nghiêng là mốc mở mã khi thầy hỏi sâu.

## Định · Studio

**Từ ảnh tới bộ sản phẩm, AI làm phần nào?** Sonnet nhận dạng tối đa bốn vùng nổi bật thuộc danh mục cho phép, trả loại, mô tả và hộp tọa độ; ảnh mơ hồ có thể cần người dùng sửa nhãn. Tìm kiếm sinh ứng viên; mã ứng dụng kiểm tồn, ngân sách và ghim. Mô hình không đặt đơn. *`lib/vision.ts:44`, `lib/search.ts:247`, `lib/match.ts:33`.*

**Có tối ưu toàn cục không? Nếu ngân sách không đủ thì sao?** Không tối ưu trên toàn danh mục. Duyệt chính xác trong tập ứng viên khi có tối đa 4.096 tổ hợp; trên ngưỡng dùng cách chọn gần đúng rồi giảm chi phí. Món ghim được cố định, mỗi SKU phải đủ số lượng; nếu vượt ngân sách, chỉ rõ chênh lệch, không coi đó là bộ mua được. *`lib/match.ts:16`, `lib/match.ts:33`, `app/workspace.tsx:820`.*

**“Thêm một đèn nữa” khác “đổi đèn” thế nào?** Thêm một vị trí đèn, giữ đèn hiện tại nếu yêu cầu hợp lệ và còn đủ ngân sách/tồn; không tăng số lượng trong giỏ và không tự thay đèn cũ. Người mua xem đề xuất trước, rồi mới áp dụng hoặc hoàn tác. *`lib/set-intent.ts`, `lib/set-edits.ts`, `app/workspace.tsx:611`, `app/workspace.tsx:1179`.*

**Có cần chờ MongoDB xóa cache để thử hết hạn không?** Không. TTL dọn `studioIntents` bất đồng bộ; ứng dụng tự kiểm `expiresAt` rồi bỏ kết quả cũ. Kiểm thử đưa hạn về quá khứ, số lượt gọi giả lập tăng từ 6 lên 7. Đó là kiểm hành vi ứng dụng, không đo độ trễ bộ dọn TTL. *`lib/schema.ts:144`, `lib/set-intent-provider.ts:21`, `tests/ai-usage.test.ts:195`.*

## Định · Danh mục: từ khóa, vector và hỏi đáp

**Có những chỉ mục tìm kiếm nào?** `words` tìm trên mô tả với lọc loại. Nhánh truy vấn `visual` dùng chỉ mục `multimodal` trên `embedding2` 768 chiều (Gemini embedding 2, cosine), cùng không gian cho ảnh và chữ. `multimodal_float` dùng để so với bản lượng tử hóa scalar. 256 chiều của `embedding` là cấu hình cũ; `semantic` dùng Voyage 256 chiều riêng, tùy cấu hình, không thay `embedding2`. *`lib/catalogue-indexes.ts:5`, `lib/catalogue-indexes.ts:35`, `lib/search.ts:44`, `lib/embed.ts:7`.*

**Tìm bằng ảnh khác Studio thế nào?** Danh mục tìm các mặt hàng gần ảnh truy vấn, tùy chọn lọc theo loại, không tách thành nhiều vùng. Studio dùng nhận dạng vùng trước khi truy xuất/chọn bộ, và có thể dùng crop của ảnh người mua. Ảnh mẫu trả `G0` ở lần W2; đó không phải phép đo chất lượng hay bảo đảm thứ hạng. *`app/catalogue/image-search.tsx:18`, `lib/image-search.ts`, `lib/search.ts:247`.*

**`$rankFusion` khác `$scoreFusion`? Có chạy ngữ nghĩa trên site không?** Một bên gộp vị trí xếp hạng, bên kia gộp điểm sau chuẩn hóa; **Điểm gốc** là điểm từng nhánh, không phải điểm hợp nhất. Ngày 21/12/2026, cùng ví dụ chuột than chì, W6 trực tuyến có lần hiện Voyage đóng góp, lần khác hiện thử lại không dùng Voyage. Đọc **Lần chạy này** ở từng cột, không suy từ trạng thái chỉ mục. Không ghi nhận đóng góp khác với không chạy. Khi bỏ Voyage, hệ thống vẫn có thể kết hợp từ khóa và Vertex; nếu không tạo được véc-tơ thì còn đường từ khóa. Cả hai đều cần mongot. *`lib/search.ts:19`, `lib/search.ts:44`, `lib/evidence.ts:66`, `app/admin/evidence.tsx:139`.*

**Chat biết chuột rẻ nhất thế nào? Có bịa giá không?** `cheapest_products` tra danh mục, nối tồn, lọc SKU còn bán rồi sắp theo giá, không chọn “rẻ nhất” từ một danh sách xếp hạng ngắn. `show_products` lấy thẻ SKU đã tra. Giá/tồn trên thẻ đến từ DB; văn bản mô hình vẫn cần đối chiếu, nhất là khi thiếu trích dẫn. SSE gửi tiến trình rồi câu trả lời; nhanh/chậm tùy lần, không cam kết chạy mượt từng chữ. *`lib/assistant/tools.ts:30`, `lib/assistant/tools.ts:99`, `lib/assistant/agent.ts:22`, `app/api/assistant/chat/route.ts`.*

**Nếu thầy hỏi về biến thể hoặc giới hạn giá?** Tra đúng mã trước, rồi kiểm tra các mã cùng mẫu để biết tồn và giá từng biến thể. “Rẻ hơn” phải thấp hơn giá tham chiếu, không tính bằng giá. Với hai loại sản phẩm, so tổng giá hai món còn hàng với ngân sách. Không lấy kết quả cùng loại để khẳng định màu, chất liệu hay kết nối chưa được xác nhận. *`lib/assistant/tools.ts:145`.*

**Bảng 3.3 có chứng minh tìm lai tốt hơn không?** Không. Một truy vấn “orange dome”, 10 lượt mỗi cách sau khởi động, trung vị 13,14 ms từ khóa và 25,23 ms tìm lai. Dùng lại vector tổng hợp P1060 của cấu hình cũ, không đo tạo vector, không chấm độ đúng. Đây là phép đo khác với Q1 và khác so sánh trực tiếp trên site. *`docs/report/bao-cao.md:250`.*

**Q1 cho thấy scalar có lợi hơn không?** Không trong phép đo này. Đây là 50 truy vấn cục bộ ngày 20/12/2026, không phải lưu lượng người dùng hay số đo AWS. Chuẩn là truy vấn float chính xác; bỏ ID sản phẩm nguồn và so độ trùng ID trong 10 kết quả đầu. Mười bảy truy vấn có điểm bằng nhau ở ranh giới hạng 10/11. Dung lượng cấp phát là đĩa, không phải RAM. *`docs/quantization-bench.json:1`, `scripts/quantization-bench.ts`, `app/admin/quantization.tsx:8`.*

| Chỉ số Q1 | Scalar ANN | Float ANN |
| --- | ---: | ---: |
| Recall@10 theo ID | 91% | 100% |
| Độ trễ p95 | 29,55 ms | 25,10 ms |
| Dung lượng đĩa cấp phát | 19.599.360 byte | 15.634.432 byte |

## Định · Cơ sở dữ liệu và triển khai

**Vì sao MongoDB? Nhúng gì, tham chiếu gì?** Ảnh, thuộc tính và biến thể hay đọc cùng sản phẩm nên nhúng. Tồn `inventory` cập nhật độc lập theo SKU; cửa hàng dùng chung được tham chiếu. Đơn nhúng snapshot dòng hàng để giữ giá lúc đặt. BSON không có nghĩa là bỏ lược đồ; SQL vẫn hợp nếu trọng tâm là join tùy ý và khóa ngoại. *`lib/schema.ts:39`, `lib/schema.ts:68`, `docs/report/bao-cao.md:74`.*

**Có validator không? Unique multikey đảm bảo gì?** `pnpm schema` tạo hoặc cập nhật validator cho chín collection: kiểu, trường bắt buộc và ràng buộc theo loại. Unique `variants.sku` chống trùng giữa các document sản phẩm, không tự chặn giá trị lặp trong mảng của cùng một document. *`lib/schema.ts:34`, `lib/schema.ts:119`, `lib/schema.ts:129`.*

**Vì sao đo 20 đơn mà UI có 10? Có nhanh hơn 5.000 lần không?** Ngày 16/12/2026, trên 100.000 đơn seed ở `goc_e2e`, cùng bộ lọc cửa hàng/ngày và `limit(20)`, ép quét tự nhiên đọc 100.000 document; với chỉ mục đọc 20 và vẫn trả 20. Đó là tỷ lệ số tài liệu đọc, không phải thời gian. UI lấy 11 để hiện 10 và phát hiện trang sau; có thứ tự `created`, `_id` để tách ngày trùng. *`docs/report/bao-cao.md:166`, `lib/schema.ts:132`, `lib/seller-orders.ts:29`.*

**Hai người tranh món cuối thì đo gì?** Kiểm chứng admin thử cùng điều kiện giữ kho trên một SKU thử: 1 thành công, 1 xung đột, `available = 0`, `held = 1`, rồi xóa SKU thử. Kiểm thử riêng mới đi hết đường đặt đơn, hoàn tác và gửi lại; không lấy ảnh cuộc đua làm chứng cứ Stripe đã trả tiền. *`tests/race.test.ts:8`, `tests/race.test.ts:26`, `lib/checkout.ts:46`.*

**TTL dùng cho đơn hay phiên? Có Change Stream không?** Phiên kiểm hạn khi xác thực; TTL dùng cho cache lệnh Studio, không xóa đơn. Giữ hàng 45 phút, cần quét/đối soát và đổi trạng thái, hoàn tồn nếu chưa trả. Có MongoDB Change Stream trên đơn, phát SSE tới người bán/quản trị theo quyền; nó không thay cho đối soát Stripe. *`lib/auth.ts:11`, `lib/hold-duration.ts:1`, `lib/expire-holds.ts`, `lib/order-feed.ts:63`, `app/api/orders/feed/route.ts`.*

**AWS gồm gì? Có chịu mất máy không?** Next.js nhận yêu cầu qua Caddy HTTPS; MongoDB replica set và mongot ở mạng Docker riêng trên một Lightsail. Replica set phục vụ giao dịch và Change Stream; một máy không phải sẵn sàng cao. Dữ liệu seed và đối chứng nằm ở môi trường thử riêng, không lấy số thử để khẳng định năng lực của site. *`docs/deploy.md:3`, `deploy/compose.yaml`, `docs/report/bao-cao.md:120`.*

## Tuệ · Phần chừa để bổ sung

Theo phụ lục, điền câu hỏi và câu trả lời ngắn theo ba mục sau:

- **Giỏ hàng và đơn — báo giá, giữ hàng, thanh toán thử.** Mã để tra: `lib/purchases.ts:94`, `lib/checkout.ts:51`, `lib/stripe.ts:107`.
- **Người bán — cập nhật kho, xem đơn, phân trang.** Mã để tra: `app/seller/inventory/actions.ts`, `lib/seller-orders.ts:6`.
- **Quản trị — thống kê doanh thu và chi phí AI.** Mã để tra: `lib/reports.ts:42`, `lib/ai-usage.ts`.

## Đối chiếu khi thầy hỏi bằng chứng

**Video có chạy thật không?** Nhóm quay các thao tác trên AWS đêm 20 rạng sáng 21/12/2026. Hỏi zen gọi Sonnet 5.5, tìm bằng ảnh dùng `gemini-embedding-2`, còn hai cột kết hợp hiển thị kết quả từ khóa và véc-tơ. Sản phẩm là dữ liệu mẫu. Phần giải thích truy vấn MongoDB từ 3:00 đến 4:06 và số đo Q1 là bằng chứng cục bộ. Màn hình Stripe chỉ trích vùng số tiền thử nghiệm, không có thanh toán.

- **Trực tuyến W3b, 20/12/2026:** câu trả lời theo luồng giữ cả hai nguồn `G1444` và `G1890` từ hai đợt kết quả; tìm bằng ảnh có lọc đèn trả `G0` đầu tiên. Giỏ một `G1444` khớp 120.000 ₫ tại Stripe; dừng trước nhập thẻ, chưa xác nhận thanh toán hay webhook. Bảng Q1 có trên site nhưng là số đo cục bộ.
- **Trợ năng:** khi diễn tập cục bộ, nhóm kiểm tra màn hình 390 và 1440 điểm ảnh, hai giao diện sáng và tối. Bảng số liệu theo ngày nhận tiêu điểm bàn phím để cuộn ngang. Phím Esc đóng Hỏi zen và trả tiêu điểm về nút mở. Đây không phải chứng nhận cho toàn bộ trang.
- **Cục bộ:** `pnpm demo:local` mở bản dự phòng ở `http://127.0.0.1:4420/`, dùng dữ liệu mẫu `goc_e2e` và mongot trên laptop. Có thể kiểm tra `$rankFusion` bằng véc-tơ đã lưu. Hỏi zen trực tuyến, tìm bằng ảnh mới, Voyage và Stripe không nằm trong phần diễn tập này. Không dùng kết quả giả lập hay số đo Q1 để suy ra độ chính xác của mô hình, tốc độ AWS hoặc thanh toán thật.
- **Phạm vi đã giao:** khách duyệt danh mục/xem chi tiết/so sánh; ảnh danh mục và chat cần người mua. Người bán xem đơn và sửa tồn của mình, không tạo listing. Lệnh tự do là trong Studio, không phải trong giỏ.
- **Kịch bản thao tác:** `docs/demo-5min.vi.md` hoặc `docs/demo-10min.vi.md`. Khi chạy Stripe test, chỉ chủ demo tự nhập thẻ test; chuyển hướng thành công không đồng nghĩa đã trả tiền.
