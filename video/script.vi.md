# Kịch bản demo zen · 6 phút

**Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)**

Nhóm 14 · 126CPQH02 · Nguyễn Hữu Định · Nguyễn Minh Tuệ

Đọc MongoDB là “mông-gô đi-bi”, rank fusion là “renk phiêu-giần”, Stripe là “straip”, SKU là “ét-ca-u”. Đọc 4.500.000 ₫ là “bốn triệu năm trăm nghìn đồng”. Lời đọc bên dưới dùng cách viết gần âm để giọng tổng hợp dễ đọc.

## 01-title | 22

Đây là zen, ứng dụng tái tạo góc làm việc từ ảnh theo ngân sách. Khách có thể thử bộ mẫu ngay trên trang chủ. Trong video, nhóm sẽ trình bày luồng từ ảnh đến đặt giữ hàng, cùng các thao tác trên cơ sở dữ liệu phi quan hệ.

## 02-photo | 43

Người mua tải một ảnh bàn làm việc. Máy chủ chuẩn hóa ảnh trước khi gửi cho mô hình nhận dạng. Trên ảnh có nhãn cho từng nhóm sản phẩm. Người mua kiểm tra lại vị trí và mô tả, rồi xác nhận để phối bộ.

Hệ thống tìm phụ kiện tương tự với ảnh đã gắn nhãn. Các gợi ý dựa trên mô tả và độ tương đồng. Kết quả là một tập ứng viên để chọn mua trong danh mục.

## 03-edits | 53

Tôi ghim một món muốn giữ và thử đổi ngân sách. Hệ thống phối lại các món còn lại theo mức tiền mới và tồn kho hiện tại. Món đã ghim vẫn nằm trong bộ.

Tôi có thể yêu cầu tìm món thay thế rẻ hơn. Zen hiển thị đề xuất trước, và chỉ đổi bộ khi tôi bấm áp dụng. Nút hoàn tác đưa bộ về trạng thái trước đó.

Với yêu cầu bằng chữ, tôi đặt ngân sách là bốn triệu năm trăm nghìn đồng. Trợ lý tạo một đề xuất trong phạm vi thao tác cho phép. Tôi kiểm tra rồi mới xác nhận.

## 04-catalogue | 30

Tôi hỏi giá và mã ét-ca-u của chuột trong danh mục. Trợ lý chọn các nguồn đã truy xuất. Bấm vào trích dẫn để đối chiếu tên sản phẩm, giá, mã và số lượng còn. Dữ liệu này được lấy từ cơ sở dữ liệu. Câu hỏi thiếu bằng chứng sẽ nhận thông báo không đủ thông tin.

## 05-hold | 30

Tôi kiểm tra bộ sản phẩm trong giỏ rồi đặt giữ hàng. Máy chủ kiểm tra giá và lượng còn trước khi tạo đơn. Khi giữ hàng, lượng có thể bán giảm và lượng đang giữ tăng. Nếu người mua hủy đơn, hệ thống trả lượng đang giữ về tồn kho.

## 06-stripe | 22

Khi bật chế độ thử nghiệm, giỏ có mục thanh toán thử. Đơn chỉ được xác nhận đã trả tiền khi máy chủ đối chiếu phiên thanh toán với Straip. Đây là luồng thử nghiệm, không thu tiền thật.

## 09-mongo | 90

Một document sản phẩm chứa tên, nhóm sản phẩm và mảng biến thể. Mỗi biến thể có mã ét-ca-u và giá. Tồn kho được lưu riêng theo mã để cập nhật chính xác khi có nhiều người cùng mua.

Hai chỉ mục tìm kiếm là words và visual. Khi cả hai sẵn sàng, mong-gô đi-bi có thể tìm theo từ khóa và tìm các vector gần nhau về nghĩa. Renk phiêu-giần kết hợp thứ hạng từ hai nhánh. Bằng chứng trên màn hình chỉ hiện tên giai đoạn và các sản phẩm đầu tiên.

Truy vấn của người bán lọc theo người bán và sắp xếp đơn mới trước. Kế hoạch quét tự nhiên phải đọc nhiều document. Kế hoạch dùng chỉ mục có thể dừng khi đủ số đơn cần xem.

Mã thử có hai đơn vị. Giữ một món thì lượng có thể bán giảm còn một. Lượng đang giữ tăng lên một. Khi hủy, tồn kho trở lại như cũ.

## 07-seller | 27

Màn hình người bán hiển thị danh mục, tồn kho và các dòng bán gần đây. Khi chuyển trang, máy chủ tiếp tục dùng vai trò và mã người bán lấy từ phiên đăng nhập. Đơn có thể chứa nhiều cửa hàng, nhưng người bán chỉ xem các dòng thuộc cửa hàng của mình.

## 08-admin | 26

Quản trị viên xem số đơn theo ngày, sản phẩm bán chạy và doanh thu từng cửa hàng. Mục chi phí AI tổng hợp số liệu theo ngày. Việc tổng hợp đọc riêng dữ liệu đơn và chi phí để không nhân đôi chi phí khi tách từng dòng sản phẩm.

## 10-recap | 17

Bộ dữ liệu thử có năm nghìn sản phẩm và một trăm nghìn đơn lịch sử. Bốn cách tìm kiếm cùng đạt mười một trên mười hai ở ba vị trí đầu. Đây là dữ liệu tổng hợp. Cảm ơn thầy và các bạn đã theo dõi.
