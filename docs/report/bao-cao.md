# Lời mở đầu

Một ảnh bàn làm việc có thể gợi ý một chiếc đèn hợp màu. Nhưng nếu đèn đã hết hàng, hoặc mua thêm đèn khiến cả bộ vượt ngân sách thì gợi ý đó chưa đủ để đặt hàng. Vì vậy, nhóm em chia bài toán thành hai phần: nhận dạng đồ vật trong ảnh và tìm những sản phẩm thực sự có thể mua cùng nhau.

Trong đề tài **Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)**, nhóm em xây dựng ứng dụng zen. Người mua có thể sửa nhãn, ghim món muốn giữ và thay đổi ngân sách trước khi đặt. Người bán theo dõi kho và đơn của cửa hàng. Quản trị viên xem doanh thu theo ngày và chi phí sử dụng AI.

**Ba câu hỏi của nhóm**

Thông tin nào nên lưu ngay trong sản phẩm, thông tin nào phải tách riêng để hai người mua có thể đặt hàng cùng lúc?

Khi cửa hàng có nhiều đơn, MongoDB phải đọc bao nhiêu tài liệu để hiển thị một trang? Nếu hai đơn trùng thời điểm thì có bỏ sót đơn nào không?

Nếu một đơn có nhiều mặt hàng, làm sao tính doanh thu theo ngày và theo cửa hàng mà không cộng một đơn nhiều lần?

**Phạm vi thực nghiệm**

Nhóm dùng dữ liệu tổng hợp. Các ví dụ JSON được rút gọn để dễ đối chiếu. Phép đo trên dữ liệu khởi tạo và các kiểm thử có dữ liệu riêng được ghi tách biệt. Ảnh minh họa dùng dịch vụ AI và thanh toán giả lập, không có giao dịch thật.

Địa chỉ trình diễn: {{ZEN_DEPLOY_URL}}

---

# Chương 1. Cơ sở lý thuyết

**Tài liệu BSON và ranh giới cập nhật**

MongoDB tổ chức dữ liệu thành các tập hợp (collection). Mỗi tài liệu (document) có khóa _id. Khác với chuỗi JSON dùng để minh họa, BSON phân biệt kiểu ngày với chuỗi và có nhiều kiểu số. Trong zen, ngày tạo đơn là Date, còn số lượng tồn là số nguyên không âm.

Ghi trên một tài liệu có tính nguyên tử. Vì thế, nhóm đặt số còn bán được và số đang giữ của một mã hàng (SKU) cạnh nhau để thay đổi cả hai trong một phép ghi. Khi một đơn có nhiều SKU, tính nguyên tử của từng lần ghi chưa đủ: phải dùng giao dịch để mọi dòng cùng thành công hoặc cùng bị hủy.

**Chỉ mục và chi phí đọc**

Chỉ mục ghép lưu các khóa theo thứ tự xác định. Với câu hỏi “đơn mới nhất của cửa hàng nào?”, nhóm đặt mã cửa hàng trước thời gian. Nếu trường được lập chỉ mục nằm trong một mảng, một tài liệu có thể sinh nhiều khóa. Vì thế số khóa đã xét không nhất thiết bằng số tài liệu đã đọc.

| Thuật ngữ | Cách đọc trong kết quả explain |
|-------|-----------|
| COLLSCAN | Quét tài liệu trong collection. |
| IXSCAN | Duyệt khóa của chỉ mục. Có thể cần đọc thêm tài liệu gốc. |
| nReturned | Số kết quả trả về. |
| totalDocsExamined | Số lượt kiểm tra tài liệu, không phải thời gian chạy. |

**Tổng hợp và tìm kiếm**

Một pipeline chuyển kết quả của bước trước cho bước sau. Chẳng hạn, lọc đơn theo ngày rồi mới nhóm theo cửa hàng giúp giảm đầu vào của phép nhóm. Tìm kiếm lại quan tâm đến thứ hạng: một sản phẩm có thể gần với mô tả về nghĩa mà không trùng từ. Nhóm thử cả hai cách trên cùng bộ câu hỏi.

---

# Chương 2. Phân tích thiết kế hệ thống (dùng NoSQL)

**2.1. Tác nhân và ca sử dụng**

Nhóm chọn các thao tác tiêu biểu để phân biệt việc xem dữ liệu mẫu với các thao tác cần xác định chủ sở hữu.

![Hình 2.1. Các ca sử dụng chính của zen](img/use-case.svg){width=15.2cm}

Người mua chỉ sửa nhãn khi kết quả nhận dạng chưa đúng. Đây là hành vi mở rộng («extend»). Ngược lại, mỗi yêu cầu giữ hàng mới đều phải kiểm tra tồn kho («include»). Thông tin còn hàng tại lúc tìm kiếm có thể đã cũ khi người mua xác nhận.

Một đơn có thể chứa sản phẩm của nhiều cửa hàng. Vì vậy, quyền xem của người bán áp dụng đến từng dòng hàng, không chỉ đến cấp đơn. Quản trị viên cần số liệu tổng hợp, không cần xem từng giỏ hàng để tính doanh thu.

---

## 2.2. Hoạt động đặt giữ hàng

![Hình 2.2. Xử lý một yêu cầu giữ hàng mới, chưa có đơn cùng phiên bản](img/activity.svg){width=15.2cm}

Hình minh họa hai kết quả nghiệp vụ. Việc kiểm tra tồn và chuyển số lượng sang trạng thái giữ nằm trong cùng phép cập nhật có điều kiện. Nếu một dòng không đủ hàng, ứng dụng hủy cả giao dịch, kể cả những dòng vừa cập nhật trước đó.

Khi gửi lại một yêu cầu đã thành công, ứng dụng kiểm tra mã người mua và phiên bản báo giá trước khi lấy giỏ. Nhánh này trả về đơn cũ, không chạy lại quy trình trong hình.

---

## 2.3. Phân chia dữ liệu

Trình duyệt gửi thao tác đến Next.js. Phía máy chủ dùng trình điều khiển MongoDB để truy vấn và thực hiện giao dịch trên replica set. Tiến trình mongot phục vụ chỉ mục tìm kiếm. Tệp ảnh người dùng được lưu riêng; ứng dụng liên kết ảnh với kết quả nhận dạng qua mã cảnh.

**Bảng 2.1. Chín collection và cách truy cập chính**

| Collection | Dữ liệu được đọc hoặc cập nhật cùng nhau |
|-----|-------------|
| users | Tìm theo email hoặc dấu băm phiên, kiểm tra vai trò và hạn phiên. |
| sellers | Dùng chung tên cửa hàng cho nhiều sản phẩm. |
| products | Đọc mô tả, thuộc tính, ảnh và các biến thể theo danh mục. |
| inventory | Cập nhật số lượng còn bán và đang giữ theo SKU. |
| carts | Lấy giỏ hiện tại theo mã người mua, sửa theo phiên bản. |
| orders | Xem trạng thái, tổng tiền và các dòng hàng lúc đặt. |
| scenes | Lấy nhãn, vị trí và mức chắc chắn của từng vật trong ảnh. |
| studioIntents | Dùng lại lệnh đã phân tích khi còn hạn. |
| aiUsage | Tổng hợp số lượt và chi phí theo nghiệp vụ, mô hình và thời gian. |

**Kiểm tra cấu trúc.** Hàm tạo lược đồ khai báo trường bắt buộc, kiểu BSON và giới hạn mảng. Với collection đã tồn tại, nhóm dùng collMod để cập nhật quy tắc kiểm tra. Kiểm thử đếm được chín collection có bộ kiểm tra và nhận lỗi 121 khi thử ghi số tồn âm.

Quy tắc cấu trúc không thay thế việc kiểm tra quyền sở hữu hoặc sự tồn tại của mã tham chiếu. Ví dụ, một chuỗi hợp lệ về kiểu chưa chắc là SKU của người bán đang đăng nhập.

---

# Chương 3. Ứng dụng NoSQL trong zen

**3.1. Nhúng biến thể hay tách từng SKU?**

Khi người mua mở một sản phẩm, họ cần cả tên, ảnh và giá các lựa chọn. Nhóm nhúng tối đa mười biến thể. Ví dụ dưới đây dùng một chiếc đèn có một lựa chọn để minh họa.

```json
{
  "_id": "p1", "seller": "s1", "name": "Đèn bàn",
  "category": "lamp", "description": "Đèn màu kem",
  "attributes": {"finish": "kem", "shade": "vải"},
  "images": ["/item-0.webp"],
  "variants": [{"sku": "L1", "price": 250000}]
}
```

Ngược lại, cửa hàng thay đổi tồn kho mà không cần ghi lại mô tả. Nhóm tách inventory, lấy SKU làm _id. Hồ sơ cửa hàng cũng chỉ lưu một lần trong sellers. Truy vấn sau minh họa hai lần đọc khi cần cả giá và số lượng.

```js
db.products.findOne({"variants.sku": "L1"},
                    {variants: 1, seller: 1})
db.inventory.findOne({_id: "L1"})
```

**Kết quả khởi tạo.** Nhóm ghi nhận 5.000 sản phẩm và 5.990 bản ghi tồn kho, bên cạnh 20 cửa hàng, 20.000 người dùng và 100.000 đơn. Số bản ghi tồn khác số sản phẩm vì kho được quản lý theo biến thể.

**Đánh đổi.** Tách kho làm phát sinh lượt tra cứu. Bù lại, mỗi lần giữ hàng chỉ tác động đến bộ đếm của đúng SKU. Chỉ mục duy nhất trên variants.sku chặn cùng mã xuất hiện ở hai sản phẩm khác nhau nhưng không tự phát hiện hai phần tử trùng mã trong cùng một mảng.

---

## 3.2. Giỏ hiện tại và giá lúc đặt

**Vì sao đơn và giỏ cùng lưu dòng hàng?** Hai tài liệu dưới đây minh họa hai thời điểm kế tiếp. Trong carts, _id là người mua. Mỗi lần sửa báo giá thành công, ứng dụng thay revision để nhận ra một thẻ trình duyệt vẫn giữ dữ liệu cũ.

```json
{
  "_id": "b1", "revision": "r1",
  "lines": [{
    "sku": "L1", "name": "Đèn bàn", "category": "lamp",
    "image": "/item-0.webp", "seller": "s1",
    "price": 250000, "qty": 1
  }]
}
```

Khi đặt, ứng dụng lấy giỏ có đúng phiên bản rồi chuyển các dòng sang orders. Đơn giữ lại giá và tên cũ ngay cả khi cửa hàng đổi danh mục. Trường created dưới đây dùng ký pháp ngày của Extended JSON.

```json
{
  "_id": "r1", "buyer": "b1", "state": "held",
  "created": {"$date": "2026-12-16T02:00:00Z"},
  "lines": [{
    "sku": "L1", "name": "Đèn bàn", "category": "lamp",
    "image": "/item-0.webp", "seller": "s1",
    "price": 250000, "qty": 1
  }],
  "total": 250000
}
```

**Đánh đổi.** Việc sao chép làm tăng dung lượng nhưng không phải truy ngược lịch sử giá để in lại đơn. Cả hai mảng đều giới hạn ở 50 dòng. Trước khi giữ hàng, nhóm dùng $elemMatch để mã và giá phải khớp trên cùng một biến thể, tránh lấy mã của món này và giá của món khác.

---

## 3.3. Chỉ mục cho đơn của người bán

**MongoDB cần đọc bao nhiêu đơn để lấy các đơn gần nhất của một cửa hàng?** Nhóm so sánh hai kế hoạch cho cùng bộ lọc, thứ tự và giới hạn kết quả. Chỉ thay cách truy cập dữ liệu.

```js
const filter = {"lines.seller": "U20",
  created: {$lt: ISODate("2026-12-13T00:00:00Z")}}
db.orders.find(filter).sort({created: -1}).limit(20)
  .hint({$natural: 1}).explain("executionStats")
db.orders.find(filter).sort({created: -1}).limit(20)
  .hint({"lines.seller": 1, created: -1})
  .explain("executionStats")
```

**Bảng 3.1. Kế hoạch truy vấn**

| Cách truy cập | Tài liệu đã đọc | Trả về |
|--------|------|-----|
| COLLSCAN + SORT | 100.000 | 20 |
| IXSCAN + FETCH | 20 | 20 |

**Kết quả ngày 16/12/2026.** Trên 100.000 đơn vừa khởi tạo trong goc_e2e, nhóm ép quét tự nhiên để mô phỏng trường hợp không dùng chỉ mục, không xóa chỉ mục thật. Nhánh dùng chỉ mục xét 20 khóa và đọc ít tài liệu hơn 5.000 lần với bộ lọc trên.

Mỗi phần tử của lines có thể thuộc một cửa hàng khác nhau. Chỉ mục ghép bắt đầu bằng lines.seller để tìm đúng nhóm khóa trước khi duyệt theo created giảm dần. Nếu đã có thứ tự cần thiết, truy vấn có thể dừng khi đủ kết quả thay vì sắp xếp mọi đơn phù hợp.

```js
db.orders.createIndex({"lines.seller": 1, created: -1})
db.orders.createIndex({"lines.seller": 1,
                       created: -1, _id: -1})
```

**Chi phí.** Mỗi đơn mới phải cập nhật cả các khóa chỉ mục liên quan. Hai chỉ mục trên có phần đầu giống nhau. Nhóm cần đo thêm chi phí ghi và khả năng dùng chung chỉ mục dài trước khi quyết định bỏ chỉ mục ngắn. Số tài liệu đọc không cho biết trực tiếp thời gian chờ trên trình duyệt.

---

## 3.4. Con trỏ khi hai đơn trùng thời điểm

**Có thể chỉ dùng giờ tạo đơn làm mốc không?** Nếu điều kiện là created nhỏ hơn thời điểm cuối trang, những đơn còn lại có cùng thời điểm sẽ bị bỏ sót. Nhóm thêm _id làm khóa phụ và sắp xếp cả hai khóa giảm dần.

```js
db.orders.find({
  "lines.seller": seller,
  $or: [
    {created: lastDate, _id: {$lt: lastId}},
    {created: {$lt: lastDate}}
  ]
}).sort({created: -1, _id: -1}).limit(11)
```

Ứng dụng lấy tối đa 11 đơn, hiển thị 10. Nếu có đơn thứ 11, mốc chuyển trang là đơn thứ 10, không phải đơn vừa lấy dư. Đây là truy vấn giao diện, khác phép đo ở mục 3.3.

**Bảng 3.2. Kiểm thử 11 đơn có cùng thời điểm tạo**

| Trang | Kết quả kiểm thử |
|----|-------------|
| Đầu | Hiển thị 10 mã đầu theo thứ tự giảm dần, có mốc tiếp. |
| Sau | Trả đúng mã còn lại, đọc một tài liệu, không còn mốc tiếp. |

**Phạm vi dữ liệu.** Bộ lọc chọn đơn chưa đủ để bảo vệ các dòng của cửa hàng khác. Trong phép chiếu, nhóm dùng biểu thức sau và không trả trường buyer.

```js
lines: {$filter: {
  input: "$lines", as: "line",
  cond: {$eq: ["$$line.seller", {$literal: seller}]}
}}
```

Con trỏ phù hợp khi đọc tuần tự. Đổi lại, không thể nhảy thẳng đến trang thứ 100 nếu chưa biết mốc và hai lần đọc không tạo thành một ảnh chụp dữ liệu cố định.

---

## 3.5. Tìm sản phẩm theo từ khóa và vector

**Khi người mua mô tả khác câu chữ trong danh mục thì sao?** Nhánh words giới hạn danh mục và tìm trong description. Nhánh visual so sánh vector 256 chiều theo độ tương đồng cosine trong cùng danh mục. Đây là cấu trúc rút gọn của truy vấn có vector.

```js
const words = [{$search: {index: "words", compound: {
  filter: [{equals: {path: "category", value: category}}],
  should: [{text: {path: "description", query}}]
}}}, {$limit: 40}]
const visual = [{$vectorSearch: {
  index: "visual", path: "embedding", queryVector: vector,
  filter: {category}, limit: 40, numCandidates: 400
}}]
db.products.aggregate([
  {$rankFusion: {input: {pipelines: {words, visual}}}},
  {$limit: 40}
])
```

**Bảng 3.3. So sánh các phương pháp trên cùng bộ truy vấn**

| Phương pháp | Lần đo | Trung vị (ms) |
|---------|----|------|
| Từ khóa | 10 | 13,14 |
| Từ khóa và vector | 10 | 25,23 |

Nhóm tìm đèn với mô tả “orange dome”, chạy khởi động mỗi cách một lần rồi đo thời gian lấy 40 kết quả. Nhánh lai dùng vector tổng hợp tạo từ mã P1060. Đây là một truy vấn lặp lại, không đo thời gian tạo vector hay độ chính xác.

**Nhánh lai mua được gì?** Trên phép đo này, nhánh lai chậm hơn khoảng 12 ms và nhóm chưa đo chất lượng kết quả, nên báo cáo không khẳng định nhánh lai cho kết quả tốt hơn. Lý do nhóm vẫn giữ nhánh vector là trường hợp người mua chụp một chiếc đèn mà không biết gọi tên: mô tả “đèn tròn màu cam” không chứa từ nào trong description “orange dome”, nên nhánh từ khóa không trả về sản phẩm đó, còn nhánh vector vẫn so được theo hình ảnh. Đo độ chính xác trên một bộ truy vấn như vậy là việc ở phần hướng phát triển.

**Đánh đổi.** $rankFusion kết hợp vị trí thay vì cộng thẳng hai điểm có thang đo khác nhau. Hai nhánh làm tăng công việc truy xuất. Khi không có vector, hàm xếp hạng chỉ trả pipeline từ khóa. Nhánh này vẫn cần mongot.

Kết quả tìm kiếm là ứng viên, chưa phải báo giá. Studio còn đối chiếu tồn kho và chọn bộ theo ngân sách cùng các món đã ghim. Nếu không có bằng chứng phù hợp, phần hỏi đáp danh mục không nên đưa ra một mức giá tự suy đoán.

---

## 3.6. Hai người cùng giữ món cuối

**Nếu cả hai cùng thấy còn một chiếc đèn, ai được đặt?** Đọc số tồn trước rồi ghi lại số mới có thể khiến cả hai cùng tưởng mình đã mua được. Nhóm đặt điều kiện đủ hàng ngay vào phép cập nhật. Đoạn sau minh họa một dòng trong giao dịch.

```js
const result = await inventory.updateOne(
  {_id: sku, available: {$gte: qty}},
  {$inc: {available: -qty, held: qty}},
  {session}
)
if (!result.matchedCount) throw new Conflict()
```

**Bảng 3.4. Kiểm thử tranh chấp trên một SKU riêng**

| Thời điểm | Còn bán | Đang giữ |
|----------|----|----|
| Trước hai yêu cầu | 1 | 0 |
| Sau một lần thành công và một xung đột | 0 | 1 |

Trong kiểm thử đầy đủ với hai người mua, nhóm kiểm tra cả dòng hàng khác trong cùng giỏ. Khi một dòng thất bại, việc giữ dòng trước cũng bị hoàn tác. Gửi lại phiên bản đã thành công trả về đúng đơn cũ. Không có lần trừ kho thứ hai.

**Phạm vi giao dịch.** Trong withTransaction, ứng dụng tìm đơn cũ theo mã phiên bản và người mua, lấy và xóa giỏ khớp phiên bản, kiểm tra giá, giữ từng SKU rồi ghi đơn. Các bước này dùng cùng phiên kết nối. Nếu giao dịch thất bại, giỏ không bị mất.

**Đánh đổi.** Giao dịch nhiều tài liệu cần replica set trong môi trường của nhóm và có thể phải thử lại khi tranh chấp. Nhóm không thực hiện cuộc gọi thanh toán ngoài hệ thống bên trong giao dịch MongoDB.

---

## 3.7. Tính doanh thu mà không đếm trùng

**Một đơn có hai dòng thì tính một hay hai lần?** Với báo cáo theo ngày, mỗi đơn chỉ đóng góp một tổng tiền. Theo cửa hàng, mỗi dòng đóng góp đơn giá nhân số lượng. Nhóm lọc trước rồi dùng $facet để tách hai cách tính. Đoạn sau lược bỏ các nhánh phụ và tùy chọn loại đơn thử.

```js
const paid = {$in: ["$state", ["paid", "shipped"]]}
db.orders.aggregate([
  {$match: {created, state: {$in: ["paid","shipped","held"]}}},
  {$facet: {
    daily: [{$group: {_id: day,
      amount: {$sum: {$cond: [paid, "$total", 0]}},
      reserved: {$sum: {$cond: [paid, 0, "$total"]}}
    }}],
    shops: [{$match: {state: {$ne: "held"}}},
      {$unwind: "$lines"}, {$group: {_id: "$lines.seller",
        amount: {$sum: {$multiply: ["$lines.price",
                                   "$lines.qty"]}}
      }}]
  }}
])
```

Biến created giới hạn bảy ngày lịch theo giờ Việt Nam, đến tối đa thời điểm xem. Biến day dùng $dateToString với múi giờ Asia/Ho_Chi_Minh. Nhóm kiểm thử tại 00:30 ngày 07/02/2000, với các đơn nằm cả trong và ngoài khoảng thời gian cần tính.

| Ngày kiểm thử | Đơn đã bán | Doanh thu (đ) | Đang giữ (đ) |
|------|-----|------|------|
| 01/02 | 1 | 40 | 0 |
| 07/02 | 1 | 40 | 200 |

**Kết quả.** Hai đơn đã bán có hai dòng mỗi đơn nhưng tổng doanh thu chỉ là 80 đồng. Khoản giữ 200 đồng không được cộng vào doanh thu. $facet giúp dùng chung đầu vào, nhưng từng nhánh vẫn phải xử lý dữ liệu; nhánh tách dòng có thể lớn hơn nhiều so với số đơn.

---

## 3.8. Hết hạn không phải lúc nào cũng xóa

**Vì sao chỉ dùng TTL cho lệnh đã phân tích?** Nếu lệnh hết hạn, ứng dụng có thể phân tích lại. Nếu xóa đơn đang giữ, hệ thống mất căn cứ trả tồn kho và đối soát thanh toán. Hai dữ liệu đều có hạn nhưng cần cách xử lý khác nhau.

```js
db.studioIntents.createIndex(
  {expiresAt: 1}, {expireAfterSeconds: 0}
)
db.orders.createIndex({created: 1, _id: 1}, {
  partialFilterExpression: {state: "held"},
  name: "held_by_age_and_id"
})
```

**Bảng 3.5. Ba loại thời hạn trong zen**

| Đối tượng | Khi hết hạn |
|-----|-------------|
| Lệnh Studio | Đặt expiresAt sau bảy ngày. Ứng dụng kiểm tra hạn khi đọc; MongoDB dọn tài liệu bằng TTL. |
| Phiên đăng nhập | Kiểm tra hạn phiên trong truy vấn xác thực, không xóa tài khoản. |
| Đơn đang giữ | Sau 45 phút, xét điều kiện hết hạn và đối soát nếu cần. Khi chuyển từ held sang expired, trả hàng về kho. |

**Kiểm thử.** Nhóm kiểm tra chỉ mục expiresAt có expireAfterSeconds bằng 0. Ba dạng lệnh không hợp lệ đều bị từ chối với mã 121. Trong kiểm thử bộ nhớ đệm, nhóm đưa hạn về mốc thời gian đã qua để thử đường đọc lại, không chờ bảy ngày. Nhóm không đo thời điểm tiến trình TTL thực sự xóa tài liệu.

**Đánh đổi.** Chỉ mục có điều kiện chỉ chứa đơn đang giữ, giúp giới hạn phạm vi cần quét. Ứng dụng vẫn cần lịch quét và thông báo từ dịch vụ thanh toán. Nhóm không dùng change stream để xử lý hết hạn.

---

## 3.9. Ảnh đầu vào và đề xuất

Khi người mua tải ảnh góc làm việc, ứng dụng ghi một tài liệu vào scenes gồm người mua, thời điểm và các vị trí đồ vật đã nhận dạng (slots). Ảnh gốc lưu thành tệp riêng trên máy chủ, không nằm trong tài liệu. Danh sách “Ảnh của tôi” đọc scenes theo chỉ mục {buyer: 1, created: -1}, nên chỉ quét ảnh của đúng người đang đăng nhập. Mỗi lượt gọi AI được ghi vào aiUsage để kiểm tra giới hạn theo giờ.

Đề xuất trong Hình 3.2 lấy ứng viên từ truy vấn $rankFusion ở mục 3.5, sau đó đối chiếu tồn kho trong inventory và ngân sách. Khi xem hình, hãy chú ý mỗi món đều có giá và tình trạng còn hàng lấy từ MongoDB, không phải do mô hình tự sinh.

![Hình 3.1. Người mua mở phần tải ảnh trong Studio](img/photo.png){width=15.3cm}

![Hình 3.2. Đề xuất thay đổi bộ phụ kiện trước khi xác nhận](img/set.png){width=15.3cm}

---

## 3.10. Hỏi đáp và giỏ hàng

Phần hỏi đáp tìm sản phẩm trong products theo danh mục, sau đó mô hình chỉ được chọn tối đa ba tài liệu trong số tìm được làm bằng chứng. Mỗi câu trả lời kèm nguồn là sản phẩm cụ thể, và giá lấy trực tiếp từ variants.price. Trong Hình 3.3, hãy để ý các thẻ nguồn bên dưới câu trả lời.

Giỏ hàng trong Hình 3.4 là tài liệu carts có _id là người mua, như mục 3.2. Mỗi dòng giữ tên, ảnh, cửa hàng và giá lúc thêm, nên giỏ vẫn hiển thị đúng khi danh mục thay đổi. Trường revision giúp phát hiện một thẻ trình duyệt khác đang giữ dữ liệu cũ.

![Hình 3.3. Hỏi đáp về chuột máy tính và sản phẩm được dẫn làm nguồn](img/chat.png){width=15.3cm}

![Hình 3.4. Giỏ hàng và các dòng của báo giá](img/cart.png){width=15.3cm}

---

## 3.11. Xác nhận trước khi thanh toán thử

Khi người mua xác nhận, ứng dụng tạo một đơn ở trạng thái held và giảm tồn của từng SKU trong cùng một giao dịch, như mục 3.6. Đơn chưa thanh toán được chỉ mục held_by_age_and_id tìm ra để trả hàng về kho khi hết hạn, theo mục 3.8. Thanh toán dùng Stripe ở chế độ thử, không có giao dịch tiền thật.

Hình 3.6 cho thấy cùng luồng trên màn hình điện thoại: đề xuất và giỏ hàng dùng chung dữ liệu với bản máy tính.

![Hình 3.5. Bộ sản phẩm đã thêm vào giỏ trước bước thanh toán thử](img/checkout.png){width=15.3cm}

![Đề xuất](img/proposal-phone.png){width=4.6cm} ![Hình 3.6. Đề xuất và giỏ hàng trên điện thoại](img/cart-phone.png){width=4.6cm}

---

## 3.12. Đơn của cửa hàng và báo cáo chung

Trang của người bán đọc orders bằng chỉ mục {"lines.seller": 1, created: -1, _id: -1} và con trỏ ở mục 3.3 và 3.4. Người bán chỉ thấy các dòng hàng thuộc cửa hàng của mình, kể cả khi đơn có sản phẩm của nhiều cửa hàng. Trong Hình 3.7, hãy để ý các đơn được sắp theo thời gian mới nhất.

Báo cáo của quản trị viên trong Hình 3.8 dùng pipeline $facet ở mục 3.7: doanh thu theo ngày tính một lần mỗi đơn, còn doanh thu theo cửa hàng tính theo từng dòng.

![Hình 3.7. Các đơn thuộc phạm vi cửa hàng đang đăng nhập](img/seller.png){width=15.3cm}

![Hình 3.8. Báo cáo của quản trị viên theo ngày](img/admin.png){width=15.3cm}

---

# Chương 4. Kết luận và hướng phát triển

Qua bài toán mua một bộ phụ kiện, nhóm nhận thấy ranh giới tài liệu phụ thuộc vào thao tác cần bảo vệ. Biến thể thường được xem cùng sản phẩm nên có thể nhúng. Tồn kho lại được cập nhật theo SKU. Đơn hàng phải giữ được giá cũ, dù danh mục đã thay đổi.

Kiểm thử với hai người cùng đặt món cuối cho thấy chỉ một người giữ được hàng. Thử nghiệm theo ngày cũng chỉ ra vì sao không thể tách dòng trước khi tính tổng đơn. Đây là hai trường hợp mà một giao diện hiển thị đúng ở lần dùng đầu tiên chưa đủ để kết luận dữ liệu đúng.

**Giới hạn.** Dữ liệu tổng hợp không phản ánh đầy đủ cách phân bố đơn giữa các cửa hàng thật. Các lần chạy trên máy cục bộ chưa cho biết độ trễ khi nhiều người dùng cùng lúc. Ảnh chụp với dịch vụ giả lập chỉ minh họa quy trình.

**Hướng phát triển.** Nhóm muốn bổ sung truy vấn tiếng Việt dễ nhầm giữa các loại phụ kiện, đo riêng thời gian tạo vector và truy vấn, sau đó so sánh khi nhiều người cùng đặt một SKU. Một thử nghiệm khác là đo chi phí ghi trước và sau khi bỏ chỉ mục trùng tiền tố.

**Tài liệu và mã đối chiếu**

MongoDB Manual: Data Modeling, Multikey Indexes, Transactions, TTL Indexes và $facet. MongoDB Search: $search, $vectorSearch và $rankFusion.

Mã nguồn zen, phiên bản f777ecd: lib/schema.ts, lib/search.ts, lib/seller-orders.ts, lib/checkout.ts, lib/reports.ts và lib/set-intent-provider.ts.

Kiểm thử: tests/schema.test.ts, tests/seller-orders.test.ts, tests/race.test.ts, tests/admin.test.ts và tests/ai-usage.test.ts. Lần chạy lại trên cơ sở dữ liệu kiểm thử riêng đạt 170/170 sau khi lần đầu có hai kiểm thử không đạt.

---

# Phụ lục. Phân công công việc

**Nhóm 14 · Cơ sở dữ liệu phi quan hệ · 126CPQH02**

Mỗi phần có một người phụ trách chính. Tổng khối lượng của đồ án chia đều cho hai thành viên.

| Công việc | Người phụ trách |
|----------|------|
| Studio: nhận dạng ảnh, sửa nhãn, ghim món và điều chỉnh ngân sách | Nguyễn Hữu Định |
| Danh mục: tìm kiếm từ khóa, vector và hỏi đáp | Nguyễn Hữu Định |
| Cơ sở dữ liệu và triển khai: lược đồ, chỉ mục, dữ liệu thử và AWS | Nguyễn Hữu Định |
| Giỏ hàng và đơn: báo giá, giữ hàng và thanh toán thử | Nguyễn Minh Tuệ |
| Người bán: cập nhật kho, xem đơn và phân trang | Nguyễn Minh Tuệ |
| Quản trị: thống kê doanh thu và chi phí AI | Nguyễn Minh Tuệ |
| Toàn bộ đồ án | Định 50% · Tuệ 50% |
