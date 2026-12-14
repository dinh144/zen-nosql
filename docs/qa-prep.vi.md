# Vấn đáp bảo vệ đồ án NoSQL · Nhóm 14

**13:00, thứ Hai 21/12/2026 · Học phần 126CPQH02 · Thầy Lê Quân**

**Nguyễn Hữu Định và Nguyễn Minh Tuệ**

Đề tài đăng ký **“Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)”**. Các mục **Mở** trỏ tới mã nguồn hoặc lệnh để trình chiếu khi thầy hỏi sâu. Slide 5–7 đi cùng phần thiết kế và tìm kiếm, slide 10–13 đi cùng phần giao dịch và kết quả đo.

## 30 câu hỏi luyện nói

### Mô hình dữ liệu và ràng buộc

**01. Vì sao chọn MongoDB thay vì SQL?**

Nhóm đọc một sản phẩm cùng ảnh, biến thể và thuộc tính phụ thuộc danh mục, nên gom các trường đó vào một document giúp đường đọc chính gọn. SQL cũng làm được với bảng biến thể, khóa ngoại và JSON, đồng thời có lợi nếu cần nhiều JOIN tùy ý hoặc ràng buộc quan hệ do DB thực thi. Với zen, MongoDB còn cho chạy tìm kiếm lai cạnh dữ liệu catalog và dùng transaction cho nghiệp vụ giữ kho.

**Mở** `lib/schema.ts:38`, `lib/checkout.ts:49`.

**02. Tám collection chia theo nguyên tắc nào?**

`users` và `sellers` quản lý định danh, còn `products` và `inventory` tách mô tả bán hàng khỏi số lượng thay đổi thường xuyên. `carts` và `orders` lần lượt giữ báo giá hiện hành và lịch sử giao dịch. `scenes` giữ nhãn ảnh có thể sửa, còn `aiUsage` lưu lượt dùng để có thể báo cáo chi phí độc lập.

**Mở** `lib/db.ts:14`.

**03. Vì sao nhúng biến thể vào sản phẩm và tham chiếu người bán, tồn kho?**

Biến thể SKU và giá thường được đọc cùng tên, ảnh và thuộc tính sản phẩm, và validator giới hạn mỗi sản phẩm ở 10 biến thể. Nhiều sản phẩm cùng tham chiếu một người bán, còn tồn kho là một document theo SKU để cập nhật bằng một khóa và tránh tranh chấp giữa các SKU khác nhau. Tra cứu giá dùng `$elemMatch` để SKU và giá thuộc cùng một phần tử mảng.

**Mở** `lib/schema.ts:37`, `lib/schema.ts:63`, `lib/checkout.ts:59`. Lệnh `g.products.findOne({_id:"P0"},{category:1,attributes:1,variants:1})`.

**04. “Bộ” được lưu thế nào, có collection sets không?**

Ứng dụng phối bộ từ các nhãn trong `scenes` và danh sách ứng viên catalog, sau đó dùng bộ hiện chọn để tạo báo giá khi người mua bấm mua. Một người mua có một giỏ hiện hành thông qua `carts._id = buyer`, với revision mới mỗi lần thay báo giá và các dòng nhúng để đọc chung. Việc xem gợi ý hay tạo giỏ chưa làm thay đổi tồn kho.

**Mở** `app/actions.ts:45`, `lib/match.ts:15`, `lib/checkout.ts:33`.

**05. Vì sao đơn lưu snapshot thay vì chỉ lưu SKU?**

Đơn giữ tên, SKU, giá, số lượng, ảnh và người bán tại thời điểm giữ hàng để xem lại giá đã chốt và thống kê từ giao dịch gốc. Nếu danh mục đổi giá sau đó, hóa đơn và doanh thu lịch sử vẫn dùng số liệu trên đơn. SKU vẫn là khóa để tìm document tồn kho khi thanh toán, hủy hoặc hết hạn.

**Mở** `lib/schema.ts:20`, `lib/checkout.ts:74`, `lib/checkout.ts:111`.

**06. MongoDB có schema không, và validator kiểm đến đâu?**

Zen dùng `$jsonSchema` với mặc định `strict/error` cho tám collection, gồm trường bắt buộc, kiểu BSON, giới hạn mảng và tồn kho nguyên không âm. `oneOf` buộc sản phẩm có `finish` và thuộc tính tương ứng danh mục, chẳng hạn `shade` của đèn. Kiểm tra SKU tham chiếu thật, giá còn đúng và lượng kho đủ cần logic ứng dụng, vì validator xét từng document.

**Mở** `lib/schema.ts:3`, `lib/schema.ts:38`, `lib/schema.ts:102`. Lệnh kiểm validator ở phụ lục A.

**07. Thay validator có làm hỏng dữ liệu cũ hay phải xóa collection không?**

Lệnh schema dùng `collMod` trên collection đã có, nên giữ nguyên document và áp dụng validator khi ghi theo chế độ strict. Muốn nâng từ strict lên constraint cần rà soát và sửa dữ liệu cũ, chuẩn bị bằng `prepareConstraintValidationLevel` rồi mới chuyển. Nhóm đã ghi lại lần diễn tập trên MongoDB 9.0.9, còn cấu hình ứng dụng vẫn dùng strict.

**Mở** `lib/schema.ts:102`, `docs/mongodb.md:94`.

### Chỉ mục và báo cáo

**08. Chỉ mục email và phiên đăng nhập phục vụ gì?**

`email_1` là unique và server chuẩn hóa email bằng trim và chữ thường trước khi tra. `session_1` là sparse unique, cho phép tài khoản chưa có phiên, còn server tra bằng digest rồi kiểm hạn và vai trò khi cần. Trong lần đo mỗi phép tra trả một kết quả với một khóa và một document được đọc.

**Mở** `lib/auth.ts:7`, `lib/auth.ts:19`, `lib/schema.ts:110`. Chạy A, dòng `email` và `session`.

**09. Unique multikey trên variants.sku bảo đảm gì?**

MongoDB lập khóa từ các SKU trong mảng và chặn một SKU xuất hiện ở hai document sản phẩm khác nhau. Unique multikey vẫn cho phép khóa lặp bên trong cùng một document, nên nếu cần cấm lặp nội bộ phải kiểm thêm. Tra SKU và tra SKU kèm giá bằng `$elemMatch` đều dùng chỉ mục này trong lần đo.

**Mở** `lib/schema.ts:112`, `lib/checkout.ts:15`, `lib/checkout.ts:61`. Chạy A, dòng `sku` và `sku-price`.

**10. Hai chỉ mục catalog còn lại phục vụ truy vấn nào?**

`{seller:1,_id:1}` lọc theo người bán rồi đọc theo thứ tự ID để phân trang, với trang đầu đọc 10 khóa và 10 document. `{category:1,"variants.price":1}` lấy tối đa 12 sản phẩm rẻ trong danh mục, với giá nhỏ nhất của mảng dùng cho thứ tự tăng dần trong truy vấn này. Lần đo đọc 12 khóa và 12 document, và cả hai kế hoạch đều đi theo thứ tự index mà không có bước `SORT`.

**Mở** `lib/reports.ts:107`, `lib/search.ts:140`, `lib/schema.ts:113`. Chạy A, dòng `catalog` và `cheap`.

**11. Chứng minh chỉ mục đơn hàng của người bán có tác dụng thế nào?**

Truy vấn lọc `lines.seller` rồi sắp xếp `created:-1`, nên chỉ mục compound multikey tìm đúng phạm vi người bán và đọc theo thứ tự ngày. Giữ nguyên bộ lọc, sort và limit 20, em đổi `hint` để đối chứng, cả hai trả 20 nhưng quét tự nhiên đọc 100.144 document còn chỉ mục đọc 20 document và 20 khóa. Mốc 100.001 trên slide 13 là lần đo trước trên dữ liệu lúc đó.

**Mở** `lib/reports.ts:117`, `lib/schema.ts:115`. Chạy A, dòng `seller-natural` và `seller-index`.

**12. Chỉ mục nào lấy lịch sử mua và ảnh gần nhất?**

`orders` và `scenes` đều có `{buyer:1,created:-1}`, mỗi collection có chỉ mục riêng. Điều kiện bằng trên buyer cho phép đi từ document mới nhất và dừng ngay ở giới hạn, lần đo trả 10 đơn và một scene với số khóa và document đúng bằng số kết quả. Truy cập một ảnh cụ thể dùng `_id` kèm điều kiện chủ sở hữu.

**Mở** `app/actions.ts:71`, `app/page.tsx:20`, `app/photos/[id]/route.ts:10`. Chạy A, dòng `buyer-orders` và `buyer-scenes`.

**13. Báo cáo admin xử lý đơn nhiều dòng thế nào?**

Pipeline lọc `paid/shipped` theo cửa sổ bảy ngày lịch Việt Nam bằng `$match`, lần đo dùng `{created:-1,state:1}`. Trong `$facet`, nhánh đếm đơn nhóm trước khi tách dòng, còn hai nhánh còn lại dùng `$unwind` để tính doanh thu `price × qty` theo người bán và lượng bán theo SKU. Vì thế đơn ba dòng đóng góp một lượt vào số đơn và đủ ba dòng vào thống kê hàng.

**Mở** `lib/reports.ts:3`, `lib/reports.ts:21`, `lib/reports.ts:34`, `lib/schema.ts:117`. Chạy A, dòng `admin-orders`.

**14. Partial index held_by_age có lợi gì, vì sao không dùng TTL?**

`held_by_age` chỉ chứa đơn có `state:"held"`, theo thứ tự `created` để tiến trình tìm các lượt giữ đã đến hạn. Lần đo planner chọn đúng index dù lúc đó không có đơn chờ, nên có thể chứng minh đường truy vấn nhưng chưa thể đo tốc độ trên nhiều đơn chờ. TTL xóa document, còn nghiệp vụ cần giữ lịch sử và trả tồn kho trong cùng transaction.

**Mở** `lib/schema.ts:118`, `lib/expire-holds.ts:13`, `lib/checkout.ts:96`. Chạy A, dòng `held-age`.

**15. Hai index aiUsage dùng cho chi phí và hạn mức ra sao?**

`created_-1` hỗ trợ lọc ngày của báo cáo, rồi `$group` cộng chi phí theo ngày, model và nghiệp vụ, tách khỏi pipeline đơn hàng. `{buyer:1,operation:1,created:-1}` phù hợp khi tra lịch sử theo người mua, nghiệp vụ và khoảng ngày, lần đo đọc 6 khóa thay vì 19 khóa của index cũ chỉ có buyer và created. Hạn mức hiện tại cập nhật nguyên tử document `quota:<operation>:<buyer>` qua `_id_`, lọc vé trong cửa sổ một giờ và chỉ nhận lượt mới nếu còn dưới 12 lượt.

**Mở** `lib/reports.ts:68`, `lib/schema.ts:122`, `lib/ai-usage.ts:11`. Chạy A, dòng `admin-usage`, `usage-operation`, `usage-legacy` và `id-aiUsage`.

**16. Đọc explain thế nào, index _id_ có vai trò gì?**

Em xem tên index, `IXSCAN` hay `COLLSCAN`, bước `SORT`, rồi so số kết quả, khóa và document đã đọc. Index `_id_` có sẵn trên tám collection, dùng cho các phép tra định danh như kho theo SKU, giỏ theo buyer và đơn theo revision. Index tốn dung lượng và chi phí ghi, còn chỉ số 0 ms trong một lần chạy cục bộ chỉ phản ánh độ phân giải của phép đo.

**Mở** `lib/db.ts:14`, `lib/checkout.ts:52`, `lib/checkout.ts:67`. Chạy A, các dòng `id-*` và hai dòng đối chứng `seller-*`.

### Tìm kiếm, AI và ngân sách

**17. Hai chỉ mục Search hoạt động ở đâu và phục vụ truy vấn gì?**

`mongod` lưu document nguồn, còn `mongot` phục vụ hai chỉ mục tìm kiếm cập nhật bất đồng bộ. `words` lập chỉ mục mô tả và token danh mục cho `$search`, còn `visual` dùng vector embedding 256 chiều với cosine và trường lọc danh mục cho `$vectorSearch`. Mỗi nhánh đưa tối đa 40 kết quả, nhánh vector xét 400 ứng viên gần đúng.

**Mở** `deploy/compose.yaml:13`, `lib/index-catalog.ts:5`, `lib/index-catalog.ts:37`, `lib/search.ts:7`. Chạy B.

**18. $rankFusion tính điểm thế nào và vì sao dùng nó?**

Reciprocal rank fusion gom theo document và cộng `weight / (60 + rank)` từ mỗi nhánh có document đó, với rank bắt đầu ở 1 và hai trọng số mặc định bằng nhau. Một món đứng thứ 1 và thứ 3 nhận `1/61 + 1/63`, nên có thể vượt món chỉ đứng đầu ở một nhánh. Cách này kết hợp tín hiệu từ khóa và ngữ nghĩa mà không cần hiệu chỉnh thang điểm BM25 và cosine, còn `$scoreFusion` trong phép so sánh chuẩn hóa rồi lấy trung bình điểm.

**Mở** `lib/search.ts:26`, `docs/mongodb.md:70`. Chạy B, dòng `fusion`.

**19. Nếu kết quả tìm kiếm cũ, thiếu embedding hoặc hết hàng thì sao?**

Khi không có vector hoặc fusion không trả kết quả, app thử nhánh từ khóa, rồi bổ sung ứng viên giá thấp. Giá và SKU được kiểm lại trong lúc tạo báo giá, và tồn khả dụng được đọc từ `inventory` sau tìm kiếm rồi được xác nhận lại khi giữ. Nếu cả tìm kiếm từ khóa cũng lỗi, luồng phối từ ảnh có thể thất bại, nên khi demo em dùng bộ mẫu và trình bày rõ điểm bị lỗi.

**Mở** `lib/search.ts:54`, `lib/search.ts:87`, `lib/search.ts:128`, `lib/checkout.ts:15`, `docs/judging.md:44`.

**20. Phần nào là AI, phần nào là cơ sở dữ liệu?**

Claude Haiku nhận diện nhãn từ ảnh và hỗ trợ chọn trích dẫn trong trợ lý danh mục, còn Vertex tạo embedding từ văn bản mô tả và truy vấn. MongoDB lưu và truy xuất dữ liệu, chạy tìm kiếm lai, cập nhật tồn và tổng hợp báo cáo. Server kiểm tra trích dẫn, đọc giá và SKU từ catalog, và thuật toán ngân sách chọn tổ hợp theo dữ liệu đã lấy.

**Mở** `lib/vision.ts:64`, `lib/embed.ts:13`, `lib/assistant/qa.ts:10`, `lib/match.ts:15`.

**21. Bộ đề xuất có luôn vừa ngân sách và tối ưu không?**

Với tối đa 4.096 tổ hợp ứng viên, thuật toán duyệt hết để tìm điểm cao nhất trong ngân sách, tôn trọng ghim và kiểm tổng số lượng của SKU trùng. Với tập lớn hơn, nó chọn tham lam rồi thử đổi theo mức mất điểm trên mỗi đồng tiết kiệm. Nếu trong các lựa chọn đang xét không có bộ vừa tiền, có thể trả bộ vượt ngân sách hoặc không tìm được bộ, và kết quả chỉ có ý nghĩa trong tập ứng viên.

**Mở** `lib/match.ts:6`, `lib/match.ts:20`, `lib/match.ts:48`.

### Giao dịch, nhất quán, mở rộng và phân quyền

**22. Transaction checkout bắt đầu và kết thúc ở đâu?**

`addSet` tạo báo giá ngoài transaction, rồi `reserve` mở session, tìm đơn cũ theo revision và lấy đúng giỏ bằng buyer kèm revision. Cùng transaction kiểm SKU và giá, cập nhật từng kho với điều kiện `available >= qty`, chuyển số lượng từ `available` sang `held` rồi ghi đơn snapshot. Chỉ sau khi reserve thành công server mới gọi Stripe để lấy đường dẫn thanh toán.

**Mở** `lib/checkout.ts:41`, `lib/checkout.ts:49`, `app/actions.ts:83`.

**23. Hai người mua một món cuối, hoặc SKU thứ hai hết hàng thì sao?**

Mỗi SKU có một document, và thao tác cập nhật trên primary kiểm điều kiện số lượng ngay khi ghi. Khi xung đột ghi tạm thời, driver có thể thử lại transaction, còn lần chạy thấy thiếu hàng sẽ ném `Conflict` và rollback cả việc lấy giỏ lẫn cập nhật SKU trước. Nếu phản hồi bị mất sau commit, gửi lại cùng revision sẽ đọc đơn đã tạo, nên không giữ thêm hàng.

**Mở** `lib/checkout.ts:51`, `lib/checkout.ts:67`, `tests/race.test.ts:25`.

**24. Khi trả tiền, hủy hoặc hết hạn, kho đổi thế nào?**

`settle` chỉ nhận chuyển một đơn từ `held`, rồi cập nhật kho trong cùng transaction. Khi trả tiền, `held` giảm và `available` giữ nguyên vì lúc reserve đã giảm rồi, còn khi hủy hoặc hết hạn, lượng đó quay lại `available`. Quá 45 phút, tiến trình quét đối soát Stripe trước khi nhả kho và thử lại ở vòng sau nếu chưa xác định được.

**Mở** `lib/hold-duration.ts:1`, `lib/checkout.ts:89`, `lib/expire-holds.ts:6`, `lib/stripe.ts:103`, `instrumentation.ts:17`.

**25. Webhook lặp hoặc về cùng lúc với trang trả kết quả thì sao?**

Endpoint kiểm chữ ký HMAC trên raw body trong cửa sổ 300 giây, rồi lấy Checkout Session trực tiếp từ Stripe để kiểm test mode, mã đơn, số tiền, VND và trạng thái. Webhook và trang trả kết quả vào cùng `settle`, nên lần đầu chuyển `held` thành công và các lần sau đọc lại trạng thái hiện có. `Idempotency-Key` theo mã đơn bảo vệ riêng lần tạo Checkout Session, còn lỗi đối soát trả 503 để Stripe thử lại.

**Mở** `app/stripe/webhook/route.ts:4`, `lib/stripe.ts:40`, `lib/stripe.ts:82`, `lib/stripe.ts:138`, `lib/checkout.ts:97`.

**26. Replica set giúp gì và hệ thống nhất quán ở đâu?**

Replica set cung cấp primary để ghi và nền tảng transaction nhiều document, còn secondary ở cấu hình nhiều nút nhận oplog và có thể tham gia bầu primary mới khi đủ đa số. Demo đo trên replica set một nút nên chạy được transaction nhưng không có failover, và code không đặt riêng `readConcern` hay `writeConcern` ở lời gọi `withTransaction`. Nhất quán đơn và kho dựa vào transaction, trong khi chỉ mục tìm kiếm cập nhật bất đồng bộ nên cần kiểm lại dữ liệu nguồn.

**Mở** `lib/db.ts:11`, `lib/checkout.ts:49`, `deploy/mongo-init.js:5`. Chạy `g.hello()` trong A để chỉ `setName`, `isWritablePrimary` và `hosts`.

**27. Nếu phải mở rộng và shard, nhóm chọn khóa nào?**

Em sẽ đo tải trước, giữ replica set nhiều nút cho dự phòng và chỉ shard khi cần phân tải, với ứng viên `{_id:"hashed"}` cho `inventory` vì mọi cập nhật kho đã biết khóa SKU. Với `orders` em ưu tiên `{_id:"hashed"}` nếu checkout và webhook là tải chính, để tra revision đi thẳng tới shard, chấp nhận lịch sử theo buyer và báo cáo có thể phải hỏi nhiều shard. Các đơn nhiều SKU có thể cần transaction xuyên shard và một SKU quá hot vẫn là một document, nên cần đo tranh chấp, fan-out và độ trễ trước khi chọn.

**Mở** `lib/checkout.ts:52`, `lib/checkout.ts:67`, `lib/stripe.ts:144`, `app/actions.ts:76`.

**28. Buyer, seller và admin được phân quyền ở đâu?**

Server đọc vai trò từ phiên có hạn trong `users`, người đăng ký mới luôn nhận vai trò buyer. Seller được lọc bằng ID từ phiên, rồi server chỉ trả các dòng hàng của seller đó và bỏ định danh người mua khi tạo payload. Admin thấy báo cáo, còn ảnh riêng chỉ mở khi scene có buyer trùng tài khoản đăng nhập.

**Mở** `lib/auth.ts:9`, `lib/auth.ts:38`, `app/page.tsx:14`, `app/actions.ts:104`, `lib/reports.ts:138`, `app/photos/[id]/route.ts:8`.

**29. Quyền trong ứng dụng khác quyền MongoDB thế nào?**

Vai trò buyer, seller và admin do server ứng dụng thực thi, còn tài khoản MongoDB trong cấu hình deploy có `readWrite` và `dbAdmin` giới hạn vào `goc`, với tài khoản Search riêng dùng `searchCoordinator`. MongoDB và mongot ở mạng riêng của triển khai, còn mật khẩu tài khoản ứng dụng được băm Argon2id và cookie phiên dùng HttpOnly. Nếu triển khai lâu dài, em sẽ tách credential chạy ứng dụng khỏi credential dùng để áp dụng schema để giảm quyền của tiến trình runtime.

**Mở** `deploy/mongo-init.js:10`, `deploy/compose.yaml:55`, `lib/password.ts:4`, `lib/auth.ts:60`.

**30. Kết quả thực nghiệm nói được gì về chất lượng fusion?**

Trên 12 truy vấn có đánh giá, cả bốn cách đều trúng 11 lần trong top 3 và MRR 0,917, nên mẫu này chưa cho thấy lợi thế về độ liên quan của fusion. “Neon blue rubber” trượt cả bốn, trong khi trung vị riêng của aggregation là 14 ms từ khóa, 13 ms vector, 28,5 ms rank fusion và 36 ms score fusion. Nếu thầy hỏi về khả năng demo trực tiếp, đợt chấm UI có ghi một lần mongot timeout mã 50, còn chính phép đo ở phụ lục B dùng vector đã lưu và chạy trên replica set diễn tập.

**Mở** `docs/mongodb.md:70`, `docs/judging.md:44`. Chạy B để kiểm tình trạng chỉ mục hiện tại.

## 5 bước demo trực tiếp

1. **0:00–1:15 · Mở Studio và tab MongoDB.** Chạy lệnh kết nối ở A, xác nhận database `goc` và primary. Trên slide 5, mở `g.products.findOne({_id:"P0"},{category:1,attributes:1,variants:1})` và chỉ mảng SKU cùng thuộc tính theo danh mục.
2. **1:15–3:15 · Từ ảnh đến bộ.** Dùng tài khoản buyer demo để tải ảnh bàn đã chuẩn bị, sửa một nhãn, ghim một món và kéo ngân sách. Nếu dịch vụ ảnh hoặc tìm kiếm chậm, mở bộ mẫu để minh họa chọn bộ và dùng ảnh trên slide 8 để chỉ bước nhận diện.
3. **3:15–5:00 · Mở tìm kiếm và đối chứng chỉ mục.** Tab B cho thấy `words`, `visual` và ba kết quả fusion. Tab A so hai dòng `seller-natural` và `seller-index`, chỉ cùng 20 kết quả và số document đọc.
4. **5:00–8:00 · Giữ rồi nhả hàng.** Dùng môi trường demo riêng với Stripe tắt để có nút hủy. Chọn một SKU trong giỏ, thay chữ `SKU` trong `g.inventory.findOne({_id:"SKU"},{available:1,held:1})` bằng SKU đó và đọc trước khi giữ, sau khi giữ và sau khi hủy. Đọc trạng thái bằng `g.orders.findOne({_id:"REVISION"},{state:1,lines:1,total:1})` với mã đơn vừa tạo. Nếu trình bày Stripe, mở slide 10 và mã webhook để chỉ chỗ đối soát.
5. **8:00–10:00 · Đổi vai và chốt.** Mở sẵn một phiên seller và một phiên admin ở hai hồ sơ trình duyệt. Chỉ dòng hàng giới hạn theo shop, rồi số đơn và doanh thu từ `$facet`. Chốt bằng số đo trên slide 13 và giới hạn bộ 12 truy vấn.

## 5 câu bẫy và câu trả lời an toàn

**B1. “MongoDB tự bảo đảm mọi SKU trong đơn đều tồn tại chứ?”**

`$jsonSchema` kiểm hình dạng và giá trị của một document. Server tra SKU, giá và số lượng trong transaction giữ hàng, nên dữ liệu tham chiếu được kiểm tại điểm nghiệp vụ đó.

**Mở** `lib/schema.ts:63`, `lib/checkout.ts:59`.

**B2. “Giá đổi ngay sau khi checkout đọc catalog thì transaction khóa giá mới nhất chứ?”**

`reserve` đối chiếu giá theo dữ liệu transaction đọc và đóng băng báo giá khi giữ thành công. Luồng này đọc sản phẩm, nên một cập nhật giá cạnh tranh trên document sản phẩm không nhất thiết gây xung đột ghi với reserve. Nếu nghiệp vụ đòi tuần tự tuyệt đối với mọi lần sửa giá, cần thiết kế thêm cơ chế phối hợp khi ghi catalog.

**Mở** `lib/checkout.ts:59`, `lib/checkout.ts:74`.

**B3. “Search READY thì vừa hết kho sẽ biến mất ngay và fusion luôn tốt hơn?”**

READY cho biết chỉ mục có thể truy vấn, còn kết quả bán được kiểm theo kho nguồn và xác nhận lại khi giữ. Bốn phương pháp hòa trên tập 12 câu hỏi đo được, và truy vấn vật liệu không có trong seed vẫn trượt.

**Mở** `lib/search.ts:54`, `lib/checkout.ts:67`, `docs/mongodb.md:70`.

**B4. “Webhook đảm bảo Stripe chỉ gửi đúng một lần và DB biết tiền đã về ngay?”**

Stripe có thể gửi lại, còn MongoDB áp dụng thay đổi kho tối đa một lần nhờ chuyển có điều kiện từ `held`. Stripe và MongoDB có thể lệch trạng thái tạm thời giữa hai bước, nên hệ thống đọc lại Session, trả 503 khi lỗi và quét đối soát trước khi nhả kho.

**Mở** `app/stripe/webhook/route.ts:18`, `lib/checkout.ts:97`, `lib/stripe.ts:103`.

**B5. “Có replica set tức là đã chạy HA và sharding?”**

Hai replica set cục bộ trong phép đo đều có một thành viên. Cấu hình đó chạy transaction, còn HA cần các thành viên ở miền lỗi độc lập và sharding cần một cụm phân mảnh với shard key được chọn theo tải.

**Mở** `deploy/mongo-init.js:5`. Chạy `g.hello()` ở A và B để xem danh sách thành viên.

## Phụ lục A · Chạy lại explain trên rs0 (27017)

Đứng ở thư mục gốc dự án. Lệnh dùng image Docker đã có trên máy và chỉ nạp URI cục bộ từ `.env` vào môi trường tiến trình. Giữ tab này cho số liệu B-tree, mở tab khác với `qa_port=27117` cho phụ lục B. Ở bước giữ/hủy, chọn tab nối đúng database của ứng dụng demo.

```sh
qa_port=27017
MONGODB_URI=$(node --env-file=.env -e 'const u = new URL(process.env.MONGODB_URI); u.hostname = "127.0.0.1"; u.port = process.argv[1]; u.searchParams.delete("replicaSet"); u.searchParams.set("directConnection", "true"); process.stdout.write(u.href)' "$qa_port") \
  docker run --pull=never --rm -it --network host -e MONGODB_URI \
  --entrypoint mongosh mongodb/mongodb-community-server:9.0.9-ubi9 \
  --nodb --quiet --eval 'globalThis.g = connect(process.env.MONGODB_URI).getSiblingDB("goc")' --shell
```

Dán khối lệnh sau vào `mongosh`. Cột in lần lượt là nhãn, các bước của kế hoạch thắng, tên index, số trả về, document đọc, khóa đọc và mili giây. Với aggregation, đọc `executionStats` ở cấp cao nhất khi có hoặc ở `$cursor`. Cố định mốc thời gian để đối chứng dễ lặp lại, còn số đếm có thể thay đổi khi dữ liệu demo thay đổi.

```js
printjson(g.getCollectionInfos().filter(c => c.options?.validator?.$jsonSchema)
  .map(c => [c.name, c.options.validationLevel ?? "strict", c.options.validationAction ?? "error"]));
const windowStart = new Date("2026-12-07T17:00:00Z");
const sellerCutoff = new Date("2026-12-13T00:00:00Z");
const heldCutoff = new Date("2026-12-14T00:00:00Z");
function show(label, explain) {
  const plan = explain.queryPlanner?.winningPlan ?? explain.stages[0].$cursor.queryPlanner.winningPlan;
  const s = explain.executionStats ?? explain.stages[0].$cursor.executionStats;
  const stages = new Set(), indexes = new Set();
  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (node.stage) stages.add(node.stage);
    if (node.indexName) indexes.add(node.indexName);
    for (const child of Object.values(node)) walk(child);
  }
  walk(plan);
  print([label, [...stages].join("+"), [...indexes].join("+") || "-", s.nReturned,
    s.totalDocsExamined, s.totalKeysExamined, s.executionTimeMillis].join(" | "));
}
const expiry = { $gt: new Date("2026-12-14T00:00:00Z") };
const digest = g.users.findOne({ session: { $exists: true }, expires: expiry },
  { _id: 0, session: 1 })?.session;
show("email", g.users.find({email:"u21@zen.example"}).limit(1).explain("executionStats"));
if (digest) show("session", g.users.find({ session: digest, expires: expiry })
  .limit(1).explain("executionStats"));
show("sku", g.products.find({"variants.sku":"G0"},{embedding:0}).limit(1).explain("executionStats"));
show("sku-price", g.products.find({variants:{$elemMatch:{sku:"G0",price:790000}}},{_id:1}).limit(1).explain("executionStats"));
show("catalog", g.products.find({seller:"U20"},{embedding:0}).sort({_id:1}).limit(10).explain("executionStats"));
show("cheap", g.products.find({category:"lamp"},{embedding:0}).sort({"variants.price":1}).limit(12).explain("executionStats"));
show("seller-app", g.orders.find({"lines.seller":"U20"}).sort({created:-1}).limit(10).explain("executionStats"));
const seller = () => g.orders.find({"lines.seller":"U20",created:{$lt:sellerCutoff}}).sort({created:-1}).limit(20);
show("seller-natural", seller().hint({$natural:1}).explain("executionStats"));
show("seller-index", seller().hint("lines.seller_1_created_-1").explain("executionStats"));
show("buyer-orders", g.orders.find({buyer:"U21"}).sort({created:-1}).limit(10).explain("executionStats"));
show("buyer-scenes", g.scenes.find({buyer:"U21"}).sort({created:-1}).limit(1).explain("executionStats"));
const day = { $dateToString: { format: "%Y-%m-%d", date: "$created",
  timezone: "Asia/Ho_Chi_Minh" } };
const admin = [
  { $match: { created: { $gte: windowStart }, state: { $in: ["paid", "shipped"] } } },
  { $facet: {
    daily: [{ $group: { _id: day, count: { $sum: 1 } } }],
    shops: [
      { $unwind: "$lines" },
      { $group: { _id: "$lines.seller", amount: { $sum: { $multiply: ["$lines.price", "$lines.qty"] } } } },
      { $sort: { amount: -1 } },
      { $limit: 5 },
    ],
    top: [
      { $unwind: "$lines" },
      { $group: { _id: "$lines.sku", count: { $sum: "$lines.qty" },
        name: { $first: "$lines.name" }, category: { $first: "$lines.category" },
        image: { $first: "$lines.image" } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 5 },
    ],
  } },
];
show("admin-orders", g.orders.explain("executionStats").aggregate(admin));
show("held-age", g.orders.find({state:"held",created:{$lte:heldCutoff}}).sort({created:1}).explain("executionStats"));
show("admin-usage", g.aiUsage.explain("executionStats").aggregate([
  { $match: { created: { $gte: windowStart } } },
  { $group: {
    _id: { day, model: "$model", operation: { $ifNull: ["$operation", "photo"] } },
    cost: { $sum: "$costUSD" },
    count: { $sum: 1 },
  } },
  { $sort: { "_id.day": -1 } },
]));
const usage = () => g.aiUsage.find({buyer:"U21",operation:"catalogue",created:{$gte:windowStart}});
show("usage-operation", usage().hint("buyer_1_operation_1_created_-1").explain("executionStats"));
show("usage-legacy", usage().hint("buyer_1_created_-1").explain("executionStats"));
const ids = {
  users: "U21", sellers: "U20", products: "P0", inventory: "G0", carts: "U21", orders: "O0",
  scenes: g.scenes.findOne({ buyer: "U21" }, { _id: 1 })?._id, aiUsage: "quota:catalogue:U21",
};
for (const [name, id] of Object.entries(ids)) {
  if (id) show("id-" + name, g[name].find({ _id: id }, { _id: 1 }).limit(1).explain("executionStats"));
}
```

| Dòng đo | Chỉ mục được chọn hoặc chỉ định | Trả về / document đọc / khóa đọc | ms |
| --- | --- | ---: | ---: |
| email | `email_1` | 1 / 1 / 1 | 0 |
| session | `session_1` | 1 / 1 / 1 | 0 |
| sku, sku-price | `variants.sku_1` | 1 / 1 / 1 mỗi truy vấn | 0 |
| catalog | `seller_1__id_1` | 10 / 10 / 10 | 0 |
| cheap | `category_1_variants.price_1` | 12 / 12 / 12 | 0 |
| seller-app | `lines.seller_1_created_-1` | 10 / 10 / 10 | 0 |
| seller-natural | `COLLSCAN + SORT`, hint `$natural` | 20 / 100.144 / 0 | 59 |
| seller-index | `lines.seller_1_created_-1`, hint theo tên | 20 / 20 / 20 | 0 |
| buyer-orders | `orders.buyer_1_created_-1` | 10 / 10 / 10 | 0 |
| buyer-scenes | `scenes.buyer_1_created_-1` | 1 / 1 / 1 | 0 |
| admin-orders | `created_-1_state_1`, thống kê tại `$cursor` trước `$facet` | 16.245 / 16.245 / 17.214 | 74 |
| held-age | `held_by_age` | 0 / 0 / 0 | 0 |
| admin-usage | `created_-1`, `GROUP` trong kế hoạch tối ưu | 6 nhóm / 170 / 170 | 1 |
| usage-operation | `buyer_1_operation_1_created_-1`, hint theo tên | 6 / 6 / 6 | 0 |
| usage-legacy | `buyer_1_created_-1`, hint vào index cũ trên `aiUsage` | 6 / 19 / 19 | 0 |
| id-* | `_id_` trên mỗi collection | 1 / 1 / 1 mỗi truy vấn | 0 |

Số đo ngày 14/12/2026 trên MongoDB 9.0.4, `rs0` một nút. Mốc 100.144 là số document đọc trong lần quét toàn bộ, không phải đúng 100.000 đơn lịch sử do seed tạo. Hai dòng `usage-*` là phép tra lịch sử có hint để đối chứng, còn code giới hạn lượt tra bằng `_id`. Nếu không có phiên đăng nhập hoặc giỏ hiện hành, hãy đăng nhập bằng buyer demo và tạo giỏ từ UI trước khi chiếu hai truy vấn tương ứng.

## Phụ lục B · Explain Search và fusion trên zenRehearsal (27117)

Mở tab mới bằng lệnh kết nối ở A với `qa_port=27117`. Dùng embedding đã lưu của `P0` để minh họa cơ chế ngay cả khi dịch vụ tạo embedding từ câu hỏi không sẵn sàng. Vì vậy đây là kiểm tra pipeline và chỉ mục, còn kết quả đánh giá độ liên quan dùng bộ truy vấn riêng trong `docs/mongodb.md:70`. Nhánh từ khóa dưới đây yêu cầu khớp văn bản qua `must` để tiện trình chiếu. Mã ứng dụng dùng `should` tại `lib/search.ts:15`.

```js
const vector = g.products.findOne({ _id: "P0" }, { embedding: 1 }).embedding;
const indexes = g.products.aggregate([
  { $listSearchIndexes: {} },
  { $project: { _id: 0, name: 1, status: 1, queryable: 1 } },
], { maxTimeMS: 2500 }).toArray();
printjson({ dimensions: vector.length, indexes });
const words = [
  { $search: { index: "words", compound: {
    filter: [{ equals: { path: "category", value: "lamp" } }],
    must: [{ text: { path: "description", query: "orange lamp" } }],
  } } },
  { $limit: 40 },
];
const visual = [
  { $vectorSearch: { index: "visual", path: "embedding", queryVector: vector,
    filter: { category: "lamp" }, limit: 40, numCandidates: 400 } },
];
const fusion = [
  { $rankFusion: { input: { pipelines: { words, visual } } } },
  { $limit: 3 },
  { $project: { name: 1, category: 1 } },
];
for (const [name, pipeline] of Object.entries({ words, visual, fusion })) {
  const plan = g.products.explain("executionStats").aggregate(pipeline, { maxTimeMS: 5000 });
  print(name + " " + EJSON.stringify(plan.stages.map(s => [Object.keys(s)[0], s.nReturned])));
}
printjson(g.products.aggregate(fusion, { maxTimeMS: 5000 }).toArray());
```

Kết quả ngày 14/12/2026 trên MongoDB 9.0.9, `zenRehearsal` một nút. `words` và `visual` đều `READY` và `queryable: true`. Explain nhánh từ khóa có `$_internalSearchMongotRemote` trả 40 và nhánh vector có `$vectorSearch` trả 40. Explain fusion có `$unionWith` trả 80 lượt, `$group` còn 76 document và giới hạn đầu ra còn 3. Lần truy vấn sau explain trả `P0`, `P1200` và `P600`.
