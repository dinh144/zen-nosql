---
lang: vi-VN
toc-title: MỤC LỤC
---

# LỜI MỞ ĐẦU {.unnumbered}

Đề tài **Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)** giải quyết bài toán chọn một bộ phụ kiện theo ảnh, sở thích và ngân sách. Người mua tải ảnh bàn làm việc, kiểm tra nhãn gợi ý, ghim món muốn giữ, xem giá và đặt giữ hàng. Người bán xem danh mục và các dòng hàng của mình. Quản trị viên xem số đơn, doanh thu và chi phí AI.

Báo cáo trình bày cách tổ chức dữ liệu theo document, kiểm tra tính đúng của dữ liệu, tìm kiếm lai và bảo vệ tồn kho khi nhiều người mua cùng lúc. Dữ liệu kiểm thử là dữ liệu tổng hợp. Luồng thanh toán sử dụng Stripe test mode.

\newpage

# MỤC LỤC {.unnumbered}

```{=openxml}
<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \o "1-3" \h \z \u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>Cập nhật mục lục trong Word.</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>
```

# DANH MỤC BẢNG VÀ HÌNH {.unnumbered}

- Bảng 2.1. Collections trong cơ sở dữ liệu `goc`
- Bảng 2.2. Đối chiếu truy vấn SQL và MongoDB
- Bảng 3.1. Điểm đánh giá bảy phương án giao diện
- Bảng 3.2. Kết quả so sánh bốn phương pháp tìm kiếm
- Hình 2.1–2.4. Use case theo tác nhân
- Hình 2.5–2.7. Activity diagram các luồng chính
- Hình 3.1–3.10. Giao diện theo tác nhân

# Chương 1. Cơ sở lý thuyết

## 1.1. NoSQL và mô hình document

NoSQL gồm các nhóm như key-value, document, wide-column và graph. SQL mô hình hóa quan hệ bằng bảng, khóa ngoại và JOIN. MongoDB thuộc nhóm document, lưu BSON trong collection và hỗ trợ lựa chọn giữa nhúng và tham chiếu theo truy vấn. Với zen, một sản phẩm có thể chứa các biến thể và thuộc tính riêng theo danh mục. Người đọc trang sản phẩm lấy được dữ liệu liên quan trong một document. Các thực thể có vòng đời độc lập như người bán và tồn kho được tham chiếu bằng ID hoặc SKU.

## 1.2. Replica set, transaction và chỉ mục

Replica set cung cấp nền tảng cho multi-document transaction. zen cần transaction khi chuyển lượng hàng từ `available` sang `held` và ghi đơn. Đây là thao tác cần nhất quán giữa nhiều document. Chỉ mục multikey hỗ trợ truy vấn mảng. Partial index chỉ lập chỉ mục các đơn đang giữ hàng để giới hạn số document mà tiến trình hết hạn phải xét.

MongoDB Search dùng chỉ mục văn bản cho từ khóa. Vector Search dùng embedding để tìm mô tả gần nhau về nghĩa. Reciprocal rank fusion kết hợp thứ hạng của hai nhánh. Score fusion chuẩn hóa điểm trước khi kết hợp. Chỉ mục tìm kiếm cập nhật bất đồng bộ, vì vậy giá và tồn kho được đối chiếu với dữ liệu nguồn.

## 1.3. Công nghệ sử dụng

Next.js 16.5.1 chạy trên Node.js 26.15.0, kết nối MongoDB qua Node.js Driver. Claude Haiku 5.5 phân tích ảnh và phục vụ trợ lý. Vertex AI `gemini-embedding-001` tạo vector 256 chiều. Sharp chuẩn hóa ảnh. Stripe Checkout xử lý thanh toán thẻ thử nghiệm.

# Chương 2. Phân tích thiết kế hệ thống (dùng NoSQL)

## 2.1. Yêu cầu và luồng xử lý

Người mua tải ảnh, sửa nhãn, xem bộ đề xuất và chọn ngân sách. Ứng dụng tra danh mục, đọc tồn kho và tìm tổ hợp phù hợp với các món đã ghim. Người mua có thể xác nhận một đề xuất chỉnh bộ hoặc hoàn tác. Hệ thống kiểm tra lại giá và tồn kho khi tạo giỏ và khi giữ hàng. Máy chủ xác định vai trò theo phiên đăng nhập. Báo cáo người bán chỉ trả các dòng thuộc người bán đó.

| Tác nhân | Yêu cầu chức năng | Yêu cầu phi chức năng |
|---|---|---|
| Khách vãng lai | Xem bộ mẫu, thử ngân sách, đăng ký hoặc đăng nhập. | Điều khiển được bằng bàn phím; không bắt buộc đăng nhập để thử bộ mẫu. |
| Khách hàng | Tải và sửa nhãn ảnh, phối bộ, hỏi danh mục, giữ hàng và thanh toán. | Ảnh riêng tư; tồn kho nhất quán; câu trả lời có nguồn và giới hạn lượt AI. |
| Người bán | Xem, phân trang danh mục, tồn kho và dòng bán thuộc cửa hàng. | Lọc theo người bán trên server; tránh truy vấn toàn danh mục. |
| Admin | Theo dõi đơn, doanh thu, sản phẩm bán chạy và chi phí AI. | Phân quyền theo phiên; tổng hợp theo múi giờ Việt Nam và không nhân đôi số liệu. |

![Hình 2.1. Use case khách vãng lai](img/use-guest.png){width=15cm}

![Hình 2.2. Use case khách hàng](img/use-buyer.png){width=15cm}

![Hình 2.3. Use case người bán](img/use-seller.png){width=15cm}

![Hình 2.4. Use case admin](img/use-admin.png){width=15cm}

![Hình 2.5. Activity diagram ảnh, phối bộ và checkout](img/activity-photo.png){width=15cm}

![Hình 2.6. Activity diagram xem danh mục người bán](img/activity-seller.png){width=15cm}

![Hình 2.7. Activity diagram giám sát của admin](img/activity-admin.png){width=15cm}

Admin hiện có báo cáo để giám sát. Duyệt sản phẩm, khóa tài khoản và chỉnh sửa đơn từ màn hình admin chưa được triển khai.

## 2.2. Thiết kế dữ liệu

**Bảng 2.1. Collections trong cơ sở dữ liệu `goc`**

| Collection | Nội dung và quyết định thiết kế |
|---|---|
| `users` | Tài khoản, vai trò, digest phiên và hạn dùng. |
| `sellers` | Hồ sơ người bán, dùng chung ID với tài khoản. |
| `products` | Nhúng ảnh, thuộc tính, biến thể SKU/giá và embedding; tham chiếu người bán. |
| `inventory` | Một document cho mỗi SKU, chứa `available` và `held`. |
| `carts` | Một giỏ hiện hành cho mỗi người mua và một revision cho báo giá. |
| `orders` | Nhúng snapshot các dòng hàng, giá và số lượng để giữ lịch sử. |
| `scenes` | Tham chiếu người mua và nhúng danh sách nhãn có tọa độ chuẩn hóa. Ảnh JPEG nằm trong thư mục riêng. |
| `aiUsage` | Ghi số token và chi phí theo nghiệp vụ; quản lý lượt gọi theo người mua và nghiệp vụ. |
| `studioIntents` | Lưu tạm đề xuất đã phân tích; `expiresAt` có chỉ mục TTL. |

Các document bên dưới lấy từ dữ liệu demo hoặc bản chiếu demo. Ví dụ `carts` được tạo qua chính hàm tạo giỏ trên database cô lập. Các trường xác thực và embedding đầy đủ được lược bỏ.

| Collection | Trường chính và trường tùy chọn |
|---|---|
| `users` | `_id`, `email`, `role`; tùy chọn `hash`, `session`, `expires`. |
| `sellers` | `_id`, `name`. |
| `products` | `_id`, `seller`, `name`, `description`, `category`, `attributes`, `images`, `variants`; tùy chọn `embedding`. |
| `inventory` | `_id` (SKU), `available`, `held`. |
| `carts` | `_id` (buyer), `revision`, `lines`. |
| `orders` | `_id`, `buyer`, `created`, `state`, `lines`, `total`; metadata Stripe tùy chọn. |
| `scenes` | `_id`, `buyer`, `created`, `slots` với `category`, `box`, `attributes`, `uncertain`. |
| `aiUsage` | `_id`, `buyer`, `model`, `input`, `output`, `costUSD`, `created`; tùy chọn `operation`, `admissions`. |
| `studioIntents` | `_id`, `commands`, `expiresAt`. |

```json
{"_id":"U21","email":"u21@zen.example","role":"buyer"}
{"_id":"U1","name":"Mơ"}
{"_id":"P0","seller":"U2","name":"Nấm","description":"Đèn bàn Lamp Nấm · Cam đất Tangerine · dome · dành cho góc nhỏ","category":"lamp","attributes":{"finish":"Cam đất Tangerine","shade":"dome"},"images":["/item-0.webp"],"variants":[{"sku":"G0","price":790000}]}
{"_id":"G0","available":83,"held":0}
{"_id":"U21","revision":"6b54d565-31ee-459d-9e83-d1c163240dec","lines":[{"sku":"G0","price":790000,"qty":1,"name":"Nấm","category":"lamp","image":"/item-0.webp","seller":"U2"}]}
{"_id":"O0","buyer":"U16374","state":"shipped","created":"2026-07-07T02:50:28.008Z","lines":[{"sku":"G3764","price":1090000,"qty":1,"name":"Gỗ 3764","seller":"U10","category":"mouse","image":"/desk.webp"}],"total":1090000}
{"_id":"17c344de-0f87-43bc-8baf-3562b849980d","buyer":"U21","created":"2026-12-13T12:10:01.986Z","slots":[{"category":"lamp","box":[0.057,0.359,0.239,0.713],"attributes":"orange dome","uncertain":false}]}
{"_id":"1445cf88-9c3a-4056-9761-2571b6e612f8","buyer":"U21","model":"claude-haiku-5-5","input":2287,"output":825,"costUSD":0.0006412,"created":"2026-12-13T12:08:20.668Z"}
```

`$jsonSchema` ở mức strict quy định trường bắt buộc, kiểu BSON, số lượng phần tử và thuộc tính theo danh mục. `pnpm schema` dùng `collMod` cho collection hiện có. Trong rehearsal MongoDB 9.0.9, một document cũ không hợp lệ chặn chuyển sang constraint validation. Sau khi sửa document và thực hiện bước prepare, lần chuyển thành công. Thử ghi sai và thử bypass đều bị từ chối. Ứng dụng sử dụng strict validation.

Chỉ mục unique trên email chuẩn hóa và chỉ mục unique dạng sparse trên digest phiên hỗ trợ xác thực. Chỉ mục unique multikey trên `variants.sku` tìm sản phẩm theo SKU. `seller + _id` hỗ trợ phân trang danh mục người bán; `category + variants.price` hỗ trợ phương án rẻ hơn. Chỉ mục `(lines.seller, created, _id)` hỗ trợ phân trang đơn theo con trỏ với thứ tự giảm dần trên `created` và `_id`. Khi hai đơn có cùng thời điểm, `_id` quyết định thứ tự; đọc thêm một kết quả để biết có trang sau. Hai chỉ mục partial chỉ chứa đơn đang giữ. `words` lập chỉ mục danh mục và mô tả; `visual` lập chỉ mục embedding và cho phép lọc theo danh mục.

## 2.3. Đối chiếu truy vấn

**Bảng 2.2. Đối chiếu truy vấn SQL và MongoDB**

| SQL tương đương | MongoDB trong zen |
|---|---|
| `SELECT ... WHERE email = ?` | `users.findOne({ email })` |
| `JOIN product_variant ... WHERE sku = ?` | `products.findOne({ "variants.sku": sku })` |
| `WHERE seller_id = ? ORDER BY id LIMIT 10` | `find({ seller }).sort({ _id: 1 }).limit(10)` |
| `WHERE buyer_id = ? ORDER BY created DESC` | `find({ buyer }).sort({ created: -1 })` |
| `GROUP BY` doanh thu và lượng bán | `$facet`, `$unwind`, `$group` trên các dòng snapshot |
| `BEGIN`, cập nhật tồn rồi ghi đơn, `COMMIT` | `withTransaction`, `$inc` có điều kiện, `insertOne` |

Các ví dụ SQL mô tả nghiệp vụ tương đương. Phần triển khai hiện tại dùng MongoDB.

## 2.4. Giữ hàng và tính nhất quán

Transaction tiêu thụ revision chính xác của giỏ, kiểm tra giá và giảm `available` nếu còn đủ hàng. Cùng transaction tăng `held` và ghi đơn. Lỗi ở SKU thứ hai rollback các cập nhật trước đó. Gửi lại cùng revision trả về đơn đã có. Khi thanh toán, hệ thống giảm `held`. Khi hủy hoặc hết hạn, lượng giữ quay lại `available`. Điều kiện trạng thái `held` ngăn xử lý hai lần.

Thời hạn giữ là 45 phút. Tiến trình chạy lúc khởi động và mỗi phút, đối soát Stripe trước khi nhả hàng. Ứng dụng dùng lịch quét và webhook, không đăng ký change stream. TTL chỉ áp dụng cho cache lệnh `studioIntents` (hạn bảy ngày); giỏ dùng cập nhật có điều kiện theo revision, còn đơn hết hạn phải đổi trạng thái và hoàn tồn kho trong transaction, không bị TTL xóa.

# Chương 3. Ứng dụng NoSQL trong zen

## 3.1. Triển khai và giao diện

Khởi động replica set và mongot, cấu hình biến môi trường trên server, chạy `pnpm schema`, `pnpm seed`, `pnpm index`, chờ hai chỉ mục READY rồi chạy `pnpm build` và `pnpm start`. Phương án triển khai dùng máy Linux luôn chạy, HTTPS ở lớp ingress, MongoDB và mongot trong mạng riêng. Sao lưu database cùng thư mục ảnh. Phương án scale-to-zero cần dịch vụ lưu ảnh riêng và lịch gọi tác vụ hết hạn.

**URL demo:** {{ZEN_DEPLOY_URL}}

Hình 3.1a và 3.1b là ảnh mới chụp ở bản `f777ecd`, trên cơ sở dữ liệu mẫu cô lập, giao diện tiếng Việt và chế độ sáng. Hình 3.2–3.10 là ảnh minh họa lưu trong mã nguồn, không phải ảnh mới chụp.

Studio dùng phương án G, đưa ảnh góc làm việc tràn khung với các điểm đánh dấu sản phẩm. Trên máy tính, thẻ đề xuất nổi trên ảnh, cho xem sản phẩm trước và sau khi đổi, chênh lệch giá và tổng mới trước khi áp dụng. Dải sản phẩm cuộn ngang nằm cạnh thanh tổng tiền và nút mở giỏ hàng. Trên điện thoại, dải sản phẩm và đề xuất nằm trong bảng ở ngay dưới ảnh, còn thanh tổng tiền bám đáy màn hình. Giao diện có chế độ tối và sáng. Ảnh mẫu giữ nguyên khi người dùng đổi sản phẩm trong bộ.

Nhóm dựng bảy phương án và chấm ẩn danh qua ảnh chụp trên máy tính và điện thoại trước khi đọc ghi chú triển khai. Nhóm cũng đối chiếu bộ giao diện Astryx, shadcn/ui, Mantine và Base UI về khả năng tích hợp và chi phí tải. G đạt 33/40, cao nhất, vì người mua trên điện thoại có thể thấy mức ngân sách, số tiền chênh lệch và tổng mới trước khi mở giỏ. G dùng Base UI, CSS và Motion sẵn có.

**Bảng 3.1. Điểm đánh giá bảy phương án giao diện**

| Phương án | Thiết kế / 10 | Dễ dùng / 10 | Sáng tạo / 10 | Nội dung / 10 | Tổng / 40 |
|---|---:|---:|---:|---:|---:|
| G | 9 | 8 | 9 | 7 | **33** |
| F | 9 | 7 | 8 | 8 | 32 |
| B | 8 | 7 | 6 | 7 | 28 |
| E | 7 | 7 | 6 | 7 | 27 |
| D | 7 | 6 | 6 | 7 | 26 |
| C | 7 | 4 | 6 | 4 | 21 |
| A | 6 | 4 | 5 | 5 | 20 |

![Hình 3.1a. Studio máy tính: ảnh mẫu, các món, ngân sách và tổng tiền](img/guest-studio-w3.jpg){width=15cm}

![Hình 3.1b. Studio điện thoại: bảng sản phẩm và thanh tổng tiền](img/guest-studio-mobile-w3.jpg){width=6.4cm}

![Hình 3.2. Đăng nhập để tiếp tục mua hàng](img/guest-sign-in.jpg){width=15cm}

![Hình 3.3. Khách hàng tải ảnh và sửa nhãn](img/buyer-photo.jpg){width=15cm}

![Hình 3.4. Bộ sản phẩm và tổng tiền sau khi áp dụng đề xuất](img/buyer-set.jpg){width=15cm}

![Hình 3.5. Đề xuất, chênh lệch giá và thanh tổng tiền trên điện thoại ở chế độ sáng](img/buyer-preview.jpg){width=7.5cm}

![Hình 3.6. Hỏi danh mục với nguồn và giá](img/buyer-catalogue.jpg){width=15cm}

![Hình 3.7. Xác nhận giỏ và giữ hàng](img/buyer-checkout.jpg){width=15cm}

![Hình 3.8. Xem đơn và trạng thái giữ hàng](img/buyer-orders.jpg){width=15cm}

![Hình 3.9. Danh mục, tồn kho và đơn gần đây của người bán](img/seller-report.jpg){width=15cm}

![Hình 3.10. Thống kê đơn, doanh thu và chi phí AI của admin](img/admin-report.jpg){width=15cm}

## 3.2. Tìm kiếm, RAG và thanh toán

Nhánh từ khóa dùng `$search`. Nhánh vector dùng `$vectorSearch` với 400 ứng viên để lấy tối đa 40 kết quả. `$rankFusion` ghép hai nhánh. Sau đó Studio đọc tồn kho và bổ sung phương án giá thấp. Với bộ ứng viên nhỏ, thuật toán duyệt tối đa 4.096 tổ hợp; bộ lớn dùng heuristic.

RAG tìm tối đa ba sản phẩm trong danh mục và đối chiếu tồn kho, hoặc dùng các thẻ đang hiển thị nếu câu hỏi nhắc tới lưới sản phẩm. Haiku chọn chỉ số trích dẫn. Server kiểm tra liên quan và hiển thị giá, SKU, số lượng và người bán từ MongoDB. Khi thiếu bằng chứng như tải trọng, trợ lý trả “Không đủ thông tin”. Mỗi nghiệp vụ AI có giới hạn 12 lượt trong một giờ; cập nhật atomic giữ chỗ trước khi gọi dịch vụ. Các tính năng trợ lý có feature flag riêng.

Stripe dùng API `2026-11-18.endive`. Webhook kiểm tra HMAC và timestamp, đọc Checkout Session trực tiếp từ Stripe, đối chiếu mã đơn, số tiền và loại tiền trước khi chuyển trạng thái. Lặp webhook không trừ kho thêm.

## 3.3. Kết quả thực nghiệm

Seed tạo 5.000 sản phẩm, 20 người bán, 20.000 tài khoản và 100.000 đơn lịch sử. Rehearsal trên MongoDB 9.0.9 và mongot 1.80.0 có 5.000 embedding và cả hai chỉ mục READY. Truy vấn người bán trả 20 đơn. Natural scan đọc 100.001 document, còn chỉ mục compound đọc 20 document và 20 khóa.

**Bảng 3.2. Kết quả so sánh bốn phương pháp tìm kiếm**

| Phương pháp | Trúng trong top 3 / 12 | MRR | Trung vị aggregation (ms) |
|---|---:|---:|---:|
| Lexical | 11 | 0,917 | 14 |
| Vector | 11 | 0,917 | 13 |
| `$rankFusion` | 11 | 0,917 | 28,5 |
| `$scoreFusion` | 11 | 0,917 | 36 |

Truy vấn “neon blue rubber” là trường hợp trượt của cả bốn. Lexical xếp thảm nỉ màu gỗ sồi đầu tiên, còn hai phương pháp fusion xếp hai mẫu thảm linen màu cam khác nhau. Các mẫu đo có nhiều tổ hợp thuộc tính lặp. Thời gian đo không gồm tạo embedding hoặc đọc tồn kho.

Đợt kiểm thử lưu trong `docs/qa/flake-sweep.md` ghi nhận 170 bài kiểm thử đơn vị đạt, bộ Playwright cấu hình live đạt 62 ca (bỏ qua 11 ca theo cấu hình), và tám ca fixture mục tiêu đều đạt tại bản `9e6b5f9`. Đây là kết quả lịch sử, không phải kết quả chạy lại trong đợt lập báo cáo. Các phép đo tìm kiếm ở trên cũng là số liệu diễn tập được lưu trong `docs/mongodb.md`.

# Kết luận và hướng phát triển

zen minh họa ba vai trò của MongoDB trong cùng hệ thống: lưu catalog linh hoạt, truy xuất kết hợp từ khóa và vector, và giữ tồn kho bằng transaction. Snapshot bảo toàn lịch sử giá. Trợ lý dùng lại dữ liệu của cửa hàng và chỉ hiển thị nguồn kiểm chứng được.

Dữ liệu tổng hợp giới hạn khả năng đánh giá chất lượng tìm kiếm. Một lần đo cục bộ và 12 truy vấn chưa đủ để chọn phương pháp fusion cho triển khai rộng. Hướng tiếp theo là tăng bộ truy vấn có đánh giá, thử phục hồi bản sao lưu và kiểm tra phần triển khai HTTPS trước khi công bố.

# Tài liệu tham khảo {.unnumbered}

1. MongoDB. [Manual](https://www.mongodb.com/docs/manual/), [Search và Vector Search self-managed](https://www.mongodb.com/docs/search/self-managed/).
2. MongoDB. [Schema validation](https://www.mongodb.com/docs/manual/core/schema-validation/), [Transactions](https://www.mongodb.com/docs/manual/core/transactions/).
3. Stripe. [Checkout](https://docs.stripe.com/payments/checkout), [Webhook signatures](https://docs.stripe.com/webhooks/signature).
4. zen. Tài liệu dự án `docs/mongodb.md`, `docs/deploy.md`, `docs/chatbot-research.md`, `docs/dir-g.md`, `docs/ui-directions-judging.md` và `docs/review-2026-12-13.md`.

\newpage

# BẢNG CÔNG VIỆC {.unnumbered}

**BÁO CÁO BÀI TẬP LỚN HỌC PHẦN NOSQL · NHÓM 14 · 126CPQH02**

**BẢNG TỔNG HỢP CHỨC NĂNG ĐÃ THỰC HIỆN**

| MSSV | Họ tên | Email và điện thoại | Đóng góp | Số nhóm chức năng đã thực hiện |
|---|---|---|---|---|
| Chờ xác nhận | Nguyễn Hữu Định | Chờ xác nhận | 50% | 6 nhóm cùng thực hiện |
| Chờ xác nhận | Nguyễn Minh Tuệ | Chờ xác nhận | 50% | 6 nhóm cùng thực hiện |

Trong mỗi nhóm công việc, Nguyễn Hữu Định và Nguyễn Minh Tuệ cùng đóng góp 50%: Studio; danh mục và tìm kiếm; hạ tầng và kiểm thử; giỏ hàng và đơn; báo cáo người bán; báo cáo quản trị.
