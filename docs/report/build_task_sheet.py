"""Build the printable task sheet while the original teacher template is unavailable."""

import os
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
doc.add_paragraph("Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)")
doc.add_heading("Thành viên và tỷ lệ đóng góp", level=1)
table = doc.add_table(rows=0, cols=3)
table.style = "Table Grid"
for values in (("MSSV", "Họ tên", "Tỷ lệ đóng góp"), ("………………", "Nguyễn Hữu Định", "50%"), ("………………", "Nguyễn Minh Tuệ", "50%")):
    for cell, value in zip(table.add_row().cells, values):
        cell.text = value

doc.add_heading("Phân công theo nhóm công việc", level=1)
table = doc.add_table(rows=0, cols=4)
table.style = "Table Grid"
for values in (
    ("Nhóm công việc", "Nguyễn Hữu Định", "Nguyễn Minh Tuệ", "Phạm vi"),
    ("Studio", "50%", "50%", "Ảnh, nhãn, ghim và ngân sách"),
    ("Danh mục", "50%", "50%", "Chỉ mục tìm kiếm và hỏi đáp"),
    ("Hạ tầng và kiểm thử", "50%", "50%", "Replica set, schema và kiểm thử"),
    ("Giỏ hàng và đơn", "50%", "50%", "Giữ hàng và thanh toán thử"),
    ("Người bán", "50%", "50%", "Danh mục, tồn kho, dòng bán"),
    ("Quản trị", "50%", "50%", "Đơn, doanh thu, chi phí AI"),
):
    for cell, value in zip(table.add_row().cells, values):
        cell.text = value

doc.add_paragraph("Chữ ký sinh viên: …………………………")
doc.save(Path(os.environ.get("ZEN_REPORT_OUT", HERE)) / "phan-cong-nhiem-vu.docx")
