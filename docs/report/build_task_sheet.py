"""Builds phan-cong-nhiem-vu.docx: the teacher's printed task sheet, filled in for group 14.

    python3 -I build_task_sheet.py

The template's form (group, topic, members table, links) is kept; the previous group's sample
README that follows "File MD github" is replaced by a pointer to zen's own README.
Blank fields (MSSV, email, phone, video and Drive links) are left as dotted lines to write by hand
or to fill in LINKS below once they exist.
"""

import re
import shutil
import tempfile
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent
# TODO: Restore the original teacher task-sheet template before building.
TEMPLATE = Path.home() / "Downloads" / "File in ra nop trong ngay thi - Phan cong nhiem vu nhóm.docx"
OUT = HERE / "phan-cong-nhiem-vu.docx"

DOTS = "…………………………………………"
TOPIC = "Xây dựng cửa hàng bố trí góc làm việc zen với MongoDB và AI"
REPO = "https://github.com/dinh144/zen-nosql"
LINKS = {
    "guide": f"{REPO}/blob/main/docs/mongodb.md (MongoDB, mongot, Node.js và pnpm)",
    "video": DOTS,
    "drive": DOTS,
}
FUNCTIONS = [
    "Thiết kế 8 collection, $jsonSchema, chỉ mục B-tree, MongoDB Search và Vector Search",
    "Studio: đọc ảnh, sửa nhãn, ghim sản phẩm, phối bộ theo ngân sách",
    "Trợ lý: đề xuất sửa bộ và hỏi danh mục với trích dẫn MongoDB",
    "Giỏ hàng, giữ và trả tồn kho bằng transaction, Stripe Checkout test mode",
    "Báo cáo người bán và quản trị, triển khai và kiểm thử tích hợp",
]


def text_of(xml: str) -> str:
    return "".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", xml))


def plain(p: str) -> str:
    """A value line under a numbered label: same look, no list number."""
    return re.sub(r"<w:numPr>.*?</w:numPr>", "", p, flags=re.S)


def set_text(p: str, value: str) -> str:
    """The paragraph keeps its first run's formatting and says `value`."""
    runs = re.findall(r"<w:r[ >].*?</w:r>", p, flags=re.S)
    with_text = [r for r in runs if re.search(r"<w:t[ >]", r)]
    if not with_text:
        raise SystemExit(f"no text run in: {text_of(p)!r}")
    first = re.sub(r"<w:t[^>]*>[^<]*</w:t>", f'<w:t xml:space="preserve">{escape(value)}</w:t>', with_text[0], count=1)
    head = p[: p.index(runs[0])]
    tail = p[p.rindex(runs[-1]) + len(runs[-1]) :]
    return head + first + tail


def main() -> None:
    if not TEMPLATE.is_file():
        raise SystemExit(f"Missing original task-sheet template: {TEMPLATE}")
    with tempfile.TemporaryDirectory() as t:
        work = Path(t) / "u"
        with zipfile.ZipFile(TEMPLATE) as z:
            z.extractall(work)
        for link in work.rglob("*"):
            if link.is_symlink():
                link.unlink()
        doc_path = work / "word" / "document.xml"
        doc = doc_path.read_text(encoding="utf-8")
        start = doc.index("<w:body>") + len("<w:body>")
        sect = doc.rindex("<w:sectPr")
        items = re.findall(r"<w:p[ >].*?</w:p>|<w:tbl>.*?</w:tbl>", doc[start:sect], flags=re.S)

        def find(label: str) -> int:
            return next(i for i, item in enumerate(items) if label in text_of(item))

        out: list[str] = []
        for item in items[: find("File MD github") + 1]:
            text = text_of(item)
            if item.startswith("<w:tbl>"):
                out.append(member_table(item))
            elif "NHÓM 11" in text:
                out.append(set_text(item, text.replace("NHÓM 11", "NHÓM 14")))
            elif "Tên đề tài" in text:
                out.append(set_text(item, f"       Tên đề tài : {TOPIC}"))
            elif "Nguyễn Phong Nhã" in text:
                out.append(set_text(item, "Nguyễn Hữu Định (nhóm trưởng)"))
            elif "Lê Phước Suôn" in text:
                continue
            elif "Hướng dẫn sử dụng(cài đạt)" in text:
                out.append(item)
                out.append(plain(set_text(item, LINKS["guide"])))
            elif "Link quay video demo" in text:
                out.append(item)
                out.append(plain(set_text(item, LINKS["video"])))
            elif "github.com/NPNha" in text:
                out.append(set_text(item, REPO))
            elif "drive.google.com" in text:
                out.append(set_text(item, LINKS["drive"]))
            else:
                out.append(item)
        label = items[find("File MD github")]
        out.append(set_text(label, f"{REPO}/blob/main/README.md: giới thiệu, chức năng, công nghệ, cách cài đặt và chạy."))

        doc = doc[:start] + "".join(out) + doc[sect:]
        doc_path.write_text(doc, encoding="utf-8")
        OUT.unlink(missing_ok=True)
        archive = shutil.make_archive(str(OUT.with_suffix("")), "zip", work)
        Path(archive).rename(OUT)
    print(OUT)


def member_table(tbl: str) -> str:
    rows = re.findall(r"<w:tr[ >].*?</w:tr>", tbl, flags=re.S)
    header, first = rows[0], rows[1]
    cells = re.findall(r"<w:tc>.*?</w:tc>", first, flags=re.S)
    values = [DOTS[:12], "Nguyễn Hữu Định", None, None]
    new_cells = []
    for cell, value in zip(cells, values):
        paras = re.findall(r"<w:p[ >].*?</w:p>", cell, flags=re.S)
        head = cell[: cell.index(paras[0])]
        tail = cell[cell.rindex(paras[-1]) + len(paras[-1]) :]
        sample = next(p for p in paras if re.search(r"<w:t[ >]", p))
        if value is not None:
            body = set_text(sample, value)
        elif cell is cells[2]:
            body = set_text(sample, "Email: " + DOTS[:14]) + set_text(sample, "ĐT: " + DOTS[:14])
        else:
            body = "".join(set_text(sample, line) for line in FUNCTIONS)
        new_cells.append(head + body + tail)
    row = first
    for old, new in zip(cells, new_cells):
        row = row.replace(old, new, 1)
    body = tbl[: tbl.index(rows[0])] + header + row + tbl[tbl.rindex(rows[-1]) + len(rows[-1]) :]
    return body


if __name__ == "__main__":
    main()
