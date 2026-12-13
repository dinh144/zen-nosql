"""Build the printable task sheet while the original teacher template is unavailable."""

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

HERE = Path(__file__).resolve().parent
doc = Document()
section = doc.sections[0]
section.page_width, section.page_height = Cm(21), Cm(29.7)
section.top_margin = section.bottom_margin = Cm(2.1)
section.left_margin = section.right_margin = Cm(2.3)
normal = doc.styles["Normal"]
normal.font.name = "Times New Roman"
normal.font.size = Pt(12)
normal.paragraph_format.space_after = Pt(8)

title = doc.add_heading("BÁO CÁO BÀI TẬP LỚN HỌC PHẦN NOSQL", 0)
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
doc.add_paragraph("Phân công nhiệm vụ · Nhóm 14 · Lớp 126CPQH02").alignment = WD_ALIGN_PARAGRAPH.CENTER
doc.add_paragraph("Đề tài: Xây dựng cửa hàng bố trí góc làm việc zen với MongoDB và AI")
doc.add_heading("Thành viên và tỷ lệ đóng góp", level=1)
table = doc.add_table(rows=0, cols=3)
table.style = "Table Grid"
for values in (("MSSV", "Họ tên", "Tỷ lệ đóng góp"), ("………………", "Nguyễn Hữu Định", "100%")):
    for cell, value in zip(table.add_row().cells, values):
        cell.text = value

doc.add_heading("Bảng tổng hợp chức năng đã thực hiện", level=1)
table = doc.add_table(rows=0, cols=4)
table.style = "Table Grid"
for values in (
    ("MSSV", "Họ tên", "Email và điện thoại", "Số nhóm chức năng"),
    ("………………", "Nguyễn Hữu Định", "Email: ………………\nĐiện thoại: ………………", "6"),
):
    for cell, value in zip(table.add_row().cells, values):
        cell.text = value

for function in (
    "Studio: ảnh, nhãn, bộ sản phẩm và ngân sách.",
    "Danh mục: Search, Vector Search và trợ lý có dẫn nguồn.",
    "Giỏ và đơn: giữ hàng, hết hạn, Stripe Checkout.",
    "Người bán: danh mục, tồn kho, dòng bán.",
    "Admin: đơn, doanh thu và chi phí AI.",
    "Hạ tầng: validation, indexes, replica set và kiểm thử.",
):
    doc.add_paragraph(function, style="List Number")
doc.add_paragraph("Chữ ký sinh viên: …………………………")
doc.save(HERE / "phan-cong-nhiem-vu.docx")
