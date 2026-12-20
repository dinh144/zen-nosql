# Kịch bản demo zen trên AWS · 5 phút 50 giây

## 01-title | 17

Zen giúp phối lại góc làm việc từ ảnh theo ngân sách. Nhóm trình diễn trên bản triển khai với dữ liệu sản phẩm mẫu. Phần thanh toán chỉ dừng ở bước đối chiếu số tiền.

## 02-photo | 66

Tôi tải lên một bức ảnh chụp góc làm việc. Trong Studio, mô hình nhận dạng các món có trong ảnh. Những con số trên ảnh giúp tôi đối chiếu vị trí từng món với mô tả ở bảng bên cạnh.

Tôi kiểm tra các nhãn rồi chọn lưu và phối. Lúc này, hệ thống mới tìm ứng viên trong danh mục. Các món được ghép thành một bộ, với giá và tổng tiền để người mua đối chiếu ngân sách.

Nếu muốn thay một món, tôi chọn tìm món khác. Zen trình bày phương án mới trước khi thay đổi bộ hiện tại. Tôi có thể áp dụng và hoàn tác để trở về đúng bộ ban đầu.

Bây giờ, tôi muốn thêm một đèn bàn mà vẫn giữ chiếc đèn cũ, tổng cộng dưới bảy triệu đồng. Đây là yêu cầu cho cả bộ. Tôi xem phần thay đổi và tổng dự kiến trước khi quyết định.

## 04-catalogue | 39

Trong danh mục, tôi mở Hỏi zen và hỏi con chuột nào rẻ nhất mà vẫn còn hàng. Trợ lý dùng Claude Sonnet năm chấm năm. Máy chủ chạy các công cụ cố định để tra giá và tồn kho trong MongoDB. Các bước xử lý và câu trả lời được gửi về theo luồng.

Tôi kiểm tra thẻ nguồn, chọn đúng mã sản phẩm rồi bấm thêm vào giỏ. Giỏ hiện một con chuột, số lượng một và giá một trăm hai mươi nghìn đồng.

## 04-image | 23

Nếu đã có ảnh món mình muốn tìm, tôi chọn ảnh ngay trong danh mục. Gemini tạo véc-tơ cho ảnh và MongoDB tìm các sản phẩm gần nó. Khác với Studio, thao tác này tìm từng mặt hàng chứ không phối cả bộ. Tôi có thể xem mã, giá và tình trạng còn hàng.

## 05-hold | 23

Khi tôi chọn thanh toán thử, máy chủ kiểm tra lại biến thể, giá và số lượng. Việc tạo đơn và giữ tồn kho nằm trong cùng một giao dịch MongoDB. Đây là đơn vừa tạo trong trang của người mua. Trạng thái đã giữ hàng không đồng nghĩa với việc đã thanh toán.

## 06-stripe | 12

Đây là số tiền trên Straip, khớp với một trăm hai mươi nghìn đồng trong giỏ. Tôi dừng ở đây, không nhập thẻ.

## 09-mongo | 66

Để xem bên trong MongoDB, ta chuyển sang dữ liệu thử cục bộ. Sản phẩm lưu biến thể và giá. Tồn kho tách theo ét-ca-u.

Chỉ mục words phục vụ tìm theo từ khóa. Hai chỉ mục đa phương thức dùng trường embedding hai, gồm bảy trăm sáu mươi tám chiều. Renk phiêu-giần gộp thứ hạng từ khóa và véc-tơ. Truy vấn ở đây dùng véc-tơ cố định trên dữ liệu thử nghiệm.

Cùng một truy vấn lấy tối đa hai mươi đơn của một cửa hàng. So với quét tự nhiên, hãy nhìn số tài liệu phải đọc khi dùng chỉ mục ghép theo người bán và thời gian.

Mã thử có hai đơn vị. Giữ một món thì lượng có thể bán giảm còn một, lượng đang giữ tăng lên một. Hủy đơn thì số lượng trở về như cũ. Giao dịch giúp các thay đổi liên quan không bị ghi dở dang.

## 07-seller | 23

Trở lại trang trực tuyến, người bán xem sản phẩm, từng biến thể và số lượng còn trong kho. Một đơn hàng có thể chứa sản phẩm của nhiều cửa hàng. Ở trang đơn hàng, mỗi người bán chỉ xem các dòng thuộc cửa hàng mình.

## 08-admin | 62

Quản trị viên theo dõi số đơn, doanh số và chi phí trí tuệ nhân tạo. Với cùng yêu cầu tìm chuột, bảng này đặt ba kết quả cạnh nhau. Cột đầu chỉ dùng từ khóa. Hai cột sau kết hợp từ khóa và véc-tơ Gemini theo thứ hạng hoặc theo điểm. Nhánh Voyage mới được kiểm chứng ở môi trường cục bộ. Ở đây tôi không dùng hạng mô phỏng.

Bảng bên dưới là phép đo cục bộ ngày hai mươi tháng mười hai năm hai nghìn không trăm hai mươi sáu, trên năm mươi truy vấn. Độ trùng khớp mười kết quả đầu là chín mươi mốt phần trăm với scalar, một trăm phần trăm với float. Độ trễ p chín mươi lăm lần lượt là hai mươi chín phẩy năm năm và hai mươi lăm phẩy mười mili giây. Bảng cũng ghi dung lượng đĩa cấp phát, không phải bộ nhớ. Thử nghiệm này không cho thấy lợi thế tốc độ hay đĩa của scalar.

## 10-recap | 19

Từ ảnh góc bàn, người mua tìm được sản phẩm, đối chiếu nguồn và kiểm tra đơn vừa giữ. Trợ lý giúp tìm lựa chọn. Giá và tồn kho được kiểm tra lại trong cơ sở dữ liệu trước khi đặt hàng.
