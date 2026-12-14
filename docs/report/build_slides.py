"""Build the Vietnamese presentation using the supplied PowerPoint template."""

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches, Pt
from PIL import Image

HERE = Path(__file__).resolve().parent
slides = [
    ("Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)", ["Cơ sở dữ liệu phi quan hệ · Nhóm 14 · 126CPQH02", "Nguyễn Hữu Định (50%) · Nguyễn Minh Tuệ (50%)"], None),
    ("Bài toán", ["Phối phụ kiện theo ảnh, sở thích và ngân sách.", "Giữ sản phẩm đã ghim khi thử phương án khác.", "Đối chiếu tồn kho trước khi xác nhận."], "guest-studio.jpg"),
    ("Tác nhân và chức năng", ["Khách vãng lai: thử bộ mẫu.", "Khách hàng: tải ảnh, phối bộ, hỏi và giữ hàng.", "Người bán: danh mục và dòng bán.", "Admin: doanh thu, đơn và chi phí AI."], None),
    ("MongoDB trong zen", ["BSON document, strict validation và replica set.", "Search, Vector Search và rank fusion.", "Transaction giữ hàng và aggregation báo cáo."], None),
    ("Thiết kế tám collections", ["users và sellers: định danh và vai trò.", "products và inventory: biến thể nhúng, tồn kho theo SKU.", "carts và orders: revision và snapshot giá.", "scenes và aiUsage: nhãn ảnh và lịch sử chi phí."], None),
    ("Validation và chỉ mục", ["Validator yêu cầu thuộc tính theo danh mục.", "Unique multikey trên variants.sku.", "Chỉ mục seller + _id và lines.seller + created.", "Partial index held_by_age phục vụ hết hạn."], None),
    ("Tìm kiếm kết hợp", ["words: từ khóa theo danh mục.", "visual: embedding 256 chiều, cosine.", "Hai nhánh tối đa 40 kết quả, ghép bằng rank fusion.", "Đối chiếu lại tồn kho và thêm ứng viên giá thấp."], None),
    ("Demo · Từ ảnh đến bộ sản phẩm", ["Tải ảnh, kiểm tra nhãn, phối bộ.", "Ghim món cần giữ và điều chỉnh ngân sách."], "activity-photo.png"),
    ("Studio · Phương án G", ["Ảnh tràn khung, dải sản phẩm cuộn ngang và thanh tổng tiền bám đáy.", "Thẻ nổi so sánh trước và sau, chênh lệch giá và tổng mới.", "Điện thoại dùng bảng ở đáy ảnh. Có chế độ sáng và tối."], "buyer-preview.jpg"),
    ("Chọn phương án G", [], None),
    ("Demo · Trợ lý có dẫn nguồn", ["MongoDB trả dữ liệu, Haiku chọn trích dẫn.", "Server kiểm tra tính liên quan và hiển thị SKU/giá.", "Thiếu bằng chứng: không đủ thông tin."], "buyer-catalogue.jpg"),
    ("Demo · Checkout và Stripe", ["Đối chiếu revision, giá và tồn kho.", "Transaction giữ hàng trong 45 phút.", "Webhook xác thực và xử lý lặp an toàn."], "buyer-checkout.jpg"),
    ("Demo · Người bán", ["Lọc cửa hàng theo vai trò và phiên.", "Xem danh mục, tồn kho và dòng bán gần đây."], "seller-report.jpg"),
    ("Demo · Quản trị viên", ["Aggregation theo ngày Việt Nam.", "Tổng hợp đơn, sản phẩm, doanh thu và chi phí AI."], "admin-report.jpg"),
    ("Kết quả đo", ["5.000 sản phẩm · 100.000 đơn lịch sử.", "Seller query: 100.001 → 20 document đọc.", "Bốn phương pháp đạt 11/12 top 3, MRR 0,917.", "Vitest 19/19; Playwright 10 pass mỗi cấu hình."], None),
    ("Kết luận", ["MongoDB kết hợp lưu trữ document, tìm kiếm và giao dịch tồn kho.", "Kết quả fusion dựa trên 12 truy vấn có đánh giá.", "Tiếp theo: thêm truy vấn khó và diễn tập phục hồi."], None),
]
ui_scores = [
    ("Phương án", "Thiết kế", "Dễ dùng", "Sáng tạo", "Nội dung", "Tổng / 40"),
    ("G", 9, 8, 9, 7, 33),
    ("F", 9, 7, 8, 8, 32),
    ("B", 8, 7, 6, 7, 28),
    ("E", 7, 7, 6, 7, 27),
    ("D", 7, 6, 6, 7, 26),
    ("C", 7, 4, 6, 4, 21),
    ("A", 6, 4, 5, 5, 20),
]

prs = Presentation(HERE / "template.pptx")
for entry in list(prs.slides._sldIdLst):
    prs.part.drop_rel(entry.rId)
    prs.slides._sldIdLst.remove(entry)

for index, (title, bullets, figure) in enumerate(slides, 1):
    slide = prs.slides.add_slide(prs.slide_layouts[4])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = RGBColor.from_string("F6F4EB")
    heading = slide.shapes.add_textbox(Inches(.55), Inches(.4), Inches(8.9), Inches(1.4))
    heading.text_frame.word_wrap = True
    heading.text_frame.text = title
    heading.text_frame.paragraphs[0].font.size = Pt(23 if index == 1 else 29)
    heading.text_frame.paragraphs[0].font.bold = True
    body = slide.shapes.add_textbox(Inches(.62), Inches(2.05 if index == 1 else 1.65), Inches(4 if figure else 8.5), Inches(5))
    frame = body.text_frame
    frame.word_wrap = True
    for offset, bullet in enumerate(bullets):
        line = frame.add_paragraph() if offset else frame.paragraphs[0]
        line.text = "• " + bullet
        line.font.size = Pt(19 if figure else 23)
        line.space_after = Pt(15)
    if title == "Chọn phương án G":
        frame.text = ("Nhóm dựng bảy phương án, chấm ẩn danh từ ảnh chụp và đối chiếu Astryx, "
                      "shadcn/ui, Mantine và Base UI. G đạt 33/40 và hiển thị ngân sách, "
                      "chênh lệch giá và tổng mới trước khi người mua mở giỏ trên điện thoại.")
        frame.paragraphs[0].font.size = Pt(17)
        table = slide.shapes.add_table(len(ui_scores), 6, Inches(.7), Inches(2.83), Inches(8.6), Inches(3.54)).table
        for row, values in zip(table.rows, ui_scores):
            for cell, value in zip(row.cells, values):
                cell.text = str(value)
                cell.text_frame.paragraphs[0].font.size = Pt(14)
    if figure:
        path = HERE / "img" / figure
        with Image.open(path) as image:
            ratio = image.width / image.height
        width = min(4.65, 5.0 * ratio)
        slide.shapes.add_picture(str(path), Inches(4.95 + (4.65-width)/2), Inches(1.65),
                                 width=Inches(width), height=Inches(width/ratio))
    page = slide.shapes.add_textbox(Inches(9), Inches(7), Inches(.7), Inches(.35))
    page.text_frame.text = str(index)
prs.save(HERE / "slides.pptx")
