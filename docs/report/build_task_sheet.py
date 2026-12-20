"""Fill the teacher's task-sheet template (printed and brought to the exam).

The template and the members file stay outside the repo: the template carries
another class's sample students, and the members file holds student numbers,
emails and phone numbers.
Usage: ZEN_TASK_TEMPLATE=<teacher .docx> ZEN_MEMBERS=<members.json> python build_task_sheet.py
members.json: [{"mssv": "...", "name": "...", "contact": "email / phone", "share": "50%",
                "leader": true}, ...]
"""

import json
from copy import deepcopy
import os
from pathlib import Path

from docx import Document
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph

HERE = Path(__file__).resolve().parent
TOPIC = "Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)"
LEADER_WORK = (
    "Studio và danh mục",
    "- Phân tích ảnh, sửa nhãn, ghim món và chỉnh ngân sách; thêm món trong Studio và hoàn tác.",
    "- Tìm theo từ khóa, véc-tơ và ảnh; trợ lý cho người mua trả lời kèm mã sản phẩm.",
    "Cơ sở dữ liệu và triển khai",
    "- Lược đồ, chỉ mục MongoDB, dữ liệu thử và triển khai AWS.",
    "- Đo lượng tử hóa: 50 truy vấn cục bộ.",
)
MEMBER_WORK = (
    "Giỏ hàng và đơn hàng",
    "- Thêm sản phẩm vào giỏ, báo giá, giữ và hủy giữ hàng; chuyển sang Stripe thử nghiệm.",
    "Người bán",
    "- Cập nhật tồn kho, phân trang và theo dõi đơn của cửa hàng.",
    "Quản trị",
    "- Doanh thu theo ngày, trung bình 7 ngày, chi phí AI và đối chiếu kết quả tìm kiếm.",
)


def set_text(paragraph, text):
    # Hyperlinked runs (the sample emails) are not in paragraph.runs, so clear the XML directly.
    first = paragraph._p.find(".//" + qn("w:r"))
    style = deepcopy(first.find(qn("w:rPr"))) if first is not None and first.find(qn("w:rPr")) is not None else None
    for child in list(paragraph._p):
        if child.tag in (qn("w:r"), qn("w:hyperlink")):
            paragraph._p.remove(child)
    run = paragraph.add_run(text)
    if style is not None:
        run._r.insert(0, style)


def set_cell(cell, lines):
    """Rewrite a cell; lines starting with '- ' reuse the template's bulleted paragraph, others its plain one."""
    paragraphs = cell.paragraphs
    bullet = next((x._p for x in paragraphs if x._p.find(".//" + qn("w:numPr")) is not None), None)
    plain = next((x._p for x in paragraphs if x._p.find(".//" + qn("w:numPr")) is None), paragraphs[0]._p)
    anchor = paragraphs[0]._p
    for line in lines:
        is_item = line.startswith("- ") and bullet is not None
        new = deepcopy(bullet if is_item else plain)
        anchor.addprevious(new)
        set_text(Paragraph(new, cell), line[2:] if is_item else line)
    for paragraph in paragraphs:
        paragraph._p.getparent().remove(paragraph._p)


def main():
    doc = Document(os.environ["ZEN_TASK_TEMPLATE"])
    members = json.loads(Path(os.environ["ZEN_MEMBERS"]).read_text())
    assert len(members) == 2 and sum(member.get("leader") is True for member in members) == 1, "expected two members and one leader"
    assert all(member["share"] == "50%" for member in members), "expected equal shares"
    p = doc.paragraphs
    assert p[0].text.startswith("BÁO CÁO BÀI TẬP LỚN") and p[7].text.startswith("BẢNG TỔNG HỢP"), "template changed"
    set_text(p[1], TOPIC)
    member_lines = [3, 4, 5]
    for index, member in zip(member_lines, members, strict=False):
        set_text(p[index], member["name"] + (" (nhóm trưởng)" if member.get("leader") else "") + f" ({member['share']})")
    for index in member_lines[len(members):] + [6]:
        p[index]._p.getparent().remove(p[index]._p)
    table = doc.tables[0]
    rows = table.rows[1:]
    assert len(rows) == len(members), "unexpected number of template rows"
    sample_text = {cell.text.strip() for row in rows for cell in row.cells[:2] if cell.text.strip()}
    for row, member in zip(rows, members, strict=True):
        cells = row.cells
        set_cell(cells[0], [member["mssv"]])
        set_cell(cells[1], [member["name"]])
        set_cell(cells[2], [part.strip() for part in member["contact"].split("/")])
        set_cell(cells[3], LEADER_WORK if member.get("leader") is True else MEMBER_WORK)
    part = doc.part
    used = {el.get(qn("r:id")) for el in part.element.iter(qn("w:hyperlink"))}
    for rid, rel in list(part.rels.items()):
        if rel.reltype.endswith("/hyperlink") and rid not in used:
            del part.rels[rid]  # drop the sample students' mailto links
    doc.core_properties.author = doc.core_properties.last_modified_by = members[0]["name"]
    out = Path(os.environ.get("ZEN_REPORT_OUT", HERE)) / "phan-cong-nhiem-vu.docx"
    text = "\n".join([paragraph.text for paragraph in doc.paragraphs] + [cell.text for row in table.rows for cell in row.cells])
    assert all(sample not in text for sample in sample_text), "template sample left in task sheet"
    doc.save(out)
    print(out)


if __name__ == "__main__":
    main()
