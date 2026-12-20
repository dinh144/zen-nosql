# Kịch bản demo zen cục bộ · 5 phút 50 giây

## 01-title | 17

Zen giúp phối lại góc làm việc từ ảnh trong một ngân sách định trước. Video quay ứng dụng trên cơ sở dữ liệu thử nghiệm cục bộ. Những đoạn có kết quả giả lập đều được ghi rõ trên màn hình.

## 02-photo | 24

Người mua tải ảnh bàn làm việc. Mô hình nhận dạng được giả lập để hiện nhãn đèn bàn. Người mua kiểm tra lại mô tả, sửa nhãn rồi bấm lưu và phối. Ứng dụng dùng nhãn và véc-tơ mẫu cố định để tìm ứng viên, chứ không đo chất lượng nhận dạng ảnh thật.

## 03-edits | 42

Tôi ghim bàn phím rồi đổi ngân sách. Các món còn lại có thể thay đổi, nhưng món đã ghim được giữ nguyên. Tôi xem đề xuất món rẻ hơn, áp dụng rồi hoàn tác nếu chưa phù hợp.

Trong Studio, tôi yêu cầu thêm cây cảnh với ngân sách năm triệu đồng; trợ lý giả lập chỉ tạo đề xuất, còn người mua quyết định áp dụng.

## 04-catalogue | 39

Người mua mở bảng Hỏi zen trong danh mục và hỏi về một con chuột còn hàng. Video phát phản hồi giả lập thành từng đoạn để minh họa giao diện nhận dữ liệu theo luồng. Đây không phải câu trả lời của mô hình đang chạy thật.

Phản hồi dẫn đến một mã sản phẩm lấy từ cơ sở dữ liệu thử nghiệm. Tôi bấm thêm vào giỏ ngay trên nguồn trích dẫn, rồi mở giỏ để xác nhận đúng mã và đúng số lượng.

## 04-image | 23

Khi đã đăng nhập với vai trò người mua, tôi có thể tìm trong danh mục bằng ảnh. Tôi chọn ảnh mẫu rồi tìm không lọc loại sản phẩm. Mỗi kết quả có mã, giá và tình trạng tồn kho. Véc-tơ cố định chỉ kiểm tra luồng; thứ tự này không chứng minh độ liên quan của ảnh.

## 05-hold | 23

Tôi đặt giữ bộ sản phẩm trong giỏ. Máy chủ kiểm tra giá và tồn kho trước khi tạo đơn. Màn hình cho thấy đơn đã được giữ. Sau khi tôi bấm hủy, trạng thái đổi thành đã hủy và lượng hàng đang giữ được trả về kho.

## 06-stripe | 12

Đây là nút vào luồng thanh toán thử. Video không mở trang Straip, không nhập thẻ và không thực hiện thanh toán.

## 09-mongo | 66

Document sản phẩm lưu biến thể và giá. Tồn kho được tách riêng theo ét-ca-u để cập nhật đúng từng biến thể.

Chỉ mục words phục vụ tìm theo từ khóa. Hai chỉ mục đa phương thức dùng trường embedding hai, gồm bảy trăm sáu mươi tám chiều. Renk phiêu-giần gộp thứ hạng từ khóa và véc-tơ. Truy vấn ở đây dùng véc-tơ cố định trên dữ liệu thử nghiệm.

Cùng một truy vấn lấy tối đa hai mươi đơn của một cửa hàng. So với quét tự nhiên, hãy nhìn số tài liệu phải đọc khi dùng chỉ mục ghép theo người bán và thời gian.

Mã thử có hai đơn vị. Giữ một món thì lượng có thể bán giảm còn một, lượng đang giữ tăng lên một. Hủy đơn thì số lượng trở về như cũ. Giao dịch giúp các thay đổi liên quan không bị ghi dở dang.

## 07-seller | 23

Người bán xem danh mục, tồn kho và các dòng đơn gần đây. Đơn có thể chứa sản phẩm của nhiều cửa hàng, nhưng tài khoản người bán chỉ xem dòng thuộc cửa hàng mình. Video này không minh họa thao tác tạo sản phẩm mới.

## 08-admin | 62

Quản trị viên theo dõi số đơn theo ngày, doanh số và chi phí trí tuệ nhân tạo. Với cùng một truy vấn, bảng tìm kiếm so sánh chỉ từ khóa, kết hợp thứ hạng và kết hợp điểm. Nhánh ngữ nghĩa trong bản quay dùng véc-tơ thay thế. Hạng ngữ nghĩa trên bảng là kết quả mô phỏng, không phải số đo trên hệ thống thật hoặc bằng mô hình Voyage.

Bảng bên dưới là phép đo cục bộ ngày hai mươi tháng mười hai năm hai nghìn không trăm hai mươi sáu, trên năm mươi truy vấn. Độ trùng khớp mười kết quả đầu là chín mươi mốt phần trăm với scalar, một trăm phần trăm với float. Độ trễ p chín mươi lăm lần lượt là hai mươi chín phẩy năm năm và hai mươi lăm phẩy mười mili giây. Bảng cũng ghi dung lượng đĩa cấp phát, không phải bộ nhớ. Thử nghiệm này không cho thấy lợi thế tốc độ hay đĩa của scalar.

## 10-recap | 19

Zen kết nối ảnh, danh mục, giỏ và tồn kho trong một luồng. Video xác nhận giao diện và giao dịch cục bộ. Các phản hồi và hạng được đánh dấu giả lập không thay cho kiểm thử trên hệ thống triển khai thật.
