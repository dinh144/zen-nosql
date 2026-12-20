"""Build the Vietnamese talk and speaker notes using the supplied template."""

import os
from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches, Pt

from build import TOPIC

HERE = Path(__file__).resolve().parent
location = os.environ.get("ZEN_DEPLOY_URL", "[CHƯA TRIỂN KHAI — điền URL demo HTTPS]")

slides = [
    (TOPIC, ["Cơ sở dữ liệu phi quan hệ · 126CPQH02 · Nhóm 14", "Nguyễn Hữu Định (50%) · Nguyễn Minh Tuệ (50%)"], None,
     "0:00–0:30 · Giới thiệu nhóm và đề tài. Trọng tâm bài là cách tổ chức, truy vấn và cập nhật dữ liệu trong MongoDB."),
    ("Bài toán và tác nhân", ["Khách vãng lai thử bộ mẫu; người mua phối bộ theo ảnh và ngân sách.", "Người bán xem dữ liệu của cửa hàng; quản trị viên xem số liệu tổng hợp."], "use-buyer.png",
     "0:30–1:05 · Đi từ một góc bàn có sẵn tới bộ phụ kiện có thể đặt. Khách có thể thử mà chưa cần đăng nhập; thao tác riêng tư yêu cầu xác thực."),
    ("MongoDB trong kiến trúc zen", ["Next.js dùng driver MongoDB.", "Replica set cho giao dịch nhiều document; mongot phục vụ truy vấn tìm kiếm.", "Ảnh lưu riêng; MongoDB lưu chủ sở hữu và nhãn."], None,
     "1:05–1:45 · Phân biệt mongod lưu dữ liệu chính với mongot phục vụ tìm kiếm. Khi chỉ mục tìm kiếm chưa cập nhật, giá và tồn kho vẫn kiểm tra từ nguồn."),
    ("Mô hình document", ["Nhúng biến thể trong sản phẩm và snapshot dòng hàng trong đơn.", "Tách tồn kho theo SKU và tham chiếu người bán.", "Tách giỏ, ảnh, cache lệnh và nhật ký AI theo vòng đời."], None,
     "1:45–2:25 · Đọc sản phẩm và biến thể cùng nhau. Snapshot giá giúp xem lại đơn mà không lấy giá hiện tại. Tồn kho cập nhật riêng tránh ghi lên toàn bộ sản phẩm."),
    ("Validation và chỉ mục", ["Schema strict quy định kiểu và trường bắt buộc.", "Unique multikey trên variants.sku; chỉ mục ghép theo cửa hàng.", "Partial index cho đơn đang giữ; TTL chỉ cho cache đề xuất."], None,
     "2:25–3:05 · Giải thích unique sparse cho digest phiên. TTL của studioIntents dọn cache bảy ngày nhưng không hủy đơn hay trả tồn kho."),
    ("Từ khóa và vector", ["words: từ khóa có lọc danh mục.", "visual: vector 256 chiều, cosine.", "$rankFusion kết hợp thứ hạng; đối chiếu tồn kho sau truy xuất."], None,
     "3:05–3:55 · Khi không có vector, hệ thống có đường lấy kết quả từ khóa. Giới hạn của thử nghiệm: bộ câu hỏi ít, dữ liệu tổng hợp, số liệu đã lưu không phải lần đo mới."),
    ("Từ ảnh đến bộ phụ kiện", ["Tải ảnh, kiểm tra nhãn rồi tìm ứng viên.", "Ghim món và điều chỉnh ngân sách; xem tổng mới trước khi áp dụng."], "guest-studio-w3.jpg",
     "3:55–4:35 · Ảnh chụp mới của bộ mẫu. Phân biệt bước nhận dạng nhãn với bước ghép sản phẩm. Ghim là ràng buộc đầu vào cho bước phối lại."),
    ("Trợ lý Studio và danh mục", ["Chỉnh bộ bằng đề xuất, xác nhận và hoàn tác.", "Hỏi đáp danh mục hiển thị nguồn; khi thiếu dữ kiện, không đoán."], "buyer-catalogue.jpg",
     "4:35–5:15 · Hình lưu trong mã nguồn, không phải lần chụp lại. Trợ lý Studio và hỏi đáp danh mục là hai luồng khác nhau, bật bằng cờ riêng."),
    ("Giỏ và kiểm soát đồng thời", ["Mỗi báo giá có một revision.", "Sửa giỏ phải khớp buyer và revision cũ.", "Đặt lại cùng revision trả đơn đã tạo thay vì giữ hai lần."], None,
     "5:15–5:55 · Ví dụ hai tab mở cùng giỏ. Tab ghi trước đổi revision; tab còn lại phải đọc lại báo giá thay vì ghi đè."),
    ("Giao dịch giữ và trả hàng", ["Cùng transaction: kiểm tra giá và tồn, chuyển available sang held, ghi đơn.", "Hủy hoặc hết hạn: trả lượng giữ.", "Stripe chỉ ở chế độ thử nghiệm."], "buyer-checkout.jpg",
     "5:55–6:45 · Nếu không đủ hàng ở một dòng thì rollback cả đơn. Lịch quét và webhook thay vì change stream; đối soát phiên thử trước khi trả hàng."),
    ("Người bán và con trỏ", ["Lọc và chiếu chỉ các dòng của người bán.", "Sắp xếp created và _id giảm dần; lấy dư một dòng để biết còn trang."], "seller-report.jpg",
     "6:45–7:25 · Nếu hai đơn có cùng ngày giờ, dùng _id phân giải. Chỉ mục lines.seller, created, _id hỗ trợ thứ tự. Không trả thông tin người mua trong phép chiếu."),
    ("Admin và aggregation", ["$match theo cửa sổ bảy ngày UTC+7.", "$facet tách thống kê đơn và dòng; $unwind chỉ cho nhánh dòng."], "admin-report.jpg",
     "7:25–8:05 · Một đơn có nhiều sản phẩm vẫn chỉ tính một lần trong nhánh theo ngày. Mở hình báo cáo để chỉ rõ doanh thu, đơn giữ và chi phí AI."),
    ("Kết quả đã ghi nhận", ["Seed: 5.000 sản phẩm, 100.000 đơn lịch sử.", "Explain trước đây: số document đọc cho truy vấn người bán giảm từ 100.001 xuống 20.", "Bộ đo tìm kiếm: 11/12 truy vấn trúng top 3 ở mỗi phương pháp."], None,
     "8:05–8:45 · Dẫn docs/mongodb.md. Đây là mốc diễn tập với dữ liệu cụ thể, không khẳng định độ trễ hay chất lượng tương tự trên hệ thống khác."),
    ("Trình diễn và dự phòng", ["URL demo: " + location, "Ưu tiên dữ liệu giả lập cô lập khi không có mạng hoặc dịch vụ AI."], None,
     "8:45–9:25 · Không dùng tài khoản thật trong phần trình diễn. Fixture là chế độ kiểm thử cục bộ, không chứng minh kết nối AI hoặc Stripe bên ngoài."),
    ("Kết luận và hướng phát triển", ["Document linh hoạt; transaction bảo toàn tồn kho; aggregation phục vụ báo cáo.", "Mở rộng bộ đo tìm kiếm, diễn tập phục hồi và kiểm tra sau triển khai."], None,
     "9:25–10:00 · Chốt ba điểm của đồ án. Mời câu hỏi về lựa chọn nhúng, chỉ mục, nhất quán và giới hạn của dữ liệu tổng hợp."),
]

deck = Presentation(HERE / "template.pptx")
for entry in list(deck.slides._sldIdLst):
    deck.part.drop_rel(entry.rId)
    deck.slides._sldIdLst.remove(entry)

for index, (title, bullets, figure, notes) in enumerate(slides, 1):
    slide = deck.slides.add_slide(deck.slide_layouts[4])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = RGBColor.from_string("F6F4EB")
    heading = slide.shapes.add_textbox(Inches(.55), Inches(.45), Inches(8.9), Inches(1.4))
    heading.text_frame.word_wrap = True
    heading.text_frame.text = title
    heading.text_frame.paragraphs[0].font.size = Pt(23 if index == 1 else 29)
    heading.text_frame.paragraphs[0].font.bold = True
    body = slide.shapes.add_textbox(Inches(.62), Inches(2.05 if index == 1 else 1.75), Inches(4 if figure else 8.5), Inches(4.8))
    frame = body.text_frame
    frame.word_wrap = True
    for offset, bullet in enumerate(bullets):
        line = frame.add_paragraph() if offset else frame.paragraphs[0]
        line.text = "• " + bullet
        line.font.size = Pt(19 if figure else 23)
        line.space_after = Pt(14)
    if figure:
        path = HERE / "img" / figure
        with Image.open(path) as image:
            ratio = image.width / image.height
        width = min(4.65, 4.85 * ratio)
        slide.shapes.add_picture(str(path), Inches(4.95 + (4.65 - width) / 2), Inches(1.75),
                                 width=Inches(width), height=Inches(width / ratio))
    slide.notes_slide.notes_text_frame.text = notes
    page = slide.shapes.add_textbox(Inches(9), Inches(7), Inches(.7), Inches(.35))
    page.text_frame.text = str(index)

deck.save(Path(os.environ.get("ZEN_REPORT_OUT", HERE)) / "slides.pptx")
