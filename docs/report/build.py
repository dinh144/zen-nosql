"""Build the paged report from Markdown with python-docx and rsvg-convert."""

import json
import os
import re
import subprocess
from copy import deepcopy
from io import BytesIO
from pathlib import Path

from docx import Document
from docx.enum.text import WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls
from docx.shared import Cm, Pt, RGBColor

HERE = Path(__file__).resolve().parent
OUT = Path(os.environ.get("ZEN_REPORT_OUT", HERE)) / "bao-cao.docx"
TOPIC = "Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)"
COVER_TEXT = {
    "MEMBERS": "Nguyễn Hữu Định · Nguyễn Minh Tuệ",
    " “TOPIC”": TOPIC,
    "DATE": "Đà Nẵng, tháng 12 năm 2026",
}


def field(paragraph, kind, instruction=""):
    run = paragraph.add_run()._r
    run.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="{kind}"/>'))
    if instruction:
        run.append(parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> {instruction} </w:instrText>'))
        field(paragraph, "separate")


SUBHEADING = re.compile(r"^\*\*(\d+\.\d+\. [^*]+)\*\*$", re.M)
FIRST_PAGE = 4  # cover, contents, list of figures and tables
# Real page numbers measured from a rendered PDF by paginate.py; otherwise one page per section.
PAGES = json.loads(Path(os.environ["ZEN_PAGE_MAP"]).read_text()) if os.environ.get("ZEN_PAGE_MAP") else {}


def entry_line(doc, text, number, indent=0.0, bold=False, toc=False):
    entry = doc.add_paragraph()
    fmt = entry.paragraph_format
    fmt.tab_stops.add_tab_stop(Cm(15.2), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
    fmt.left_indent = Cm(indent)
    fmt.space_after = Pt(4)
    if toc:
        field(entry, "begin", r'TOC \o "1-2" \h')
    entry.add_run(f"{text}\t{PAGES.get(text, number)}").bold = bold
    return entry


def contents(doc, pages):
    title = doc.add_paragraph("MỤC LỤC")
    title.runs[0].bold = True
    entries = []
    for number, page in enumerate(pages, FIRST_PAGE):
        heading = page.splitlines()[0]
        entries.append((heading.lstrip("# "), number, heading.startswith("##")))
        entries += [(sub, number, True) for sub in SUBHEADING.findall(page)]
    for index, (text, number, sub) in enumerate(entries):
        entry = entry_line(doc, text, number, .5 if sub else 0, not sub, toc=not index)
    field(entry, "end")


def captions(doc, pages):
    """List of figures and tables after the contents, as the course format asks."""
    for title, pattern in (("DANH MỤC HÌNH", r"!\[(Hình [\d.]+\. [^\]]+)\]"), ("DANH MỤC BẢNG", r"^\*\*(Bảng [\d.]+\. [^*]+)\*\*$")):
        heading = doc.add_paragraph(title)
        heading.runs[0].bold = True
        if title.endswith("HÌNH"):
            heading.paragraph_format.page_break_before = True
        else:
            heading.paragraph_format.space_before = Pt(18)
        for number, page in enumerate(pages, FIRST_PAGE):
            for caption in re.findall(pattern, page, re.M):
                entry_line(doc, caption, number)


def report_table(doc, block):
    rows = [list(map(str.strip, row.strip("|").split("|"))) for row in block.splitlines()]
    widths = [len(cell) for cell in rows.pop(1)]
    table = doc.add_table(rows=0, cols=len(widths))
    table.style = "Table Grid"
    table.autofit = False
    for column, width in zip(table.columns, widths):
        column.width = Cm(15.3 * width / sum(widths))
    for index, values in enumerate(rows):
        for cell, value in zip(table.add_row().cells, values, strict=True):
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.space_before = Pt(4)
            paragraph.paragraph_format.space_after = Pt(4)
            run = paragraph.add_run(value)
            run.bold = not index
            run.font.size = Pt(12)
            if not index:
                cell._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="E2EDE9"/>'))
    return rows


def figure(doc, block):
    paragraph = doc.add_paragraph()
    paragraph.alignment = 1
    for caption, filename, width in re.findall(r'!\[(.*?)\]\((.*?)\)\{width=([\d.]+)cm\}', block):
        path = HERE / filename
        source = BytesIO(subprocess.check_output(["rsvg-convert", "-w", "1800", path])) if path.suffix == ".svg" else str(path)
        paragraph.add_run().add_picture(source, width=Cm(float(width)))
    if not paragraph.runs:
        raise ValueError(block)
    label = doc.add_paragraph(caption)
    label.alignment = 1
    label.runs[0].italic = True
    label.runs[0].font.size = Pt(11)


def main():
    doc = Document(HERE / "cover.docx")
    for paragraph in doc.paragraphs:
        for run in paragraph.runs:
            if run.text in COVER_TEXT:
                run.text = COVER_TEXT[run.text]
    doc.paragraphs[-1].style = "Normal"
    doc._element.body.append(deepcopy(doc.sections[0]._sectPr))
    footer = doc.sections[-1].footer
    footer.is_linked_to_previous = False
    page_number = footer.paragraphs[0]
    page_number.alignment = 1
    field(page_number, "begin", "PAGE")
    field(page_number, "end")
    for name, size in (("Normal", 13), ("Heading 1", 17), ("Heading 2", 16)):
        style = doc.styles[name]
        style.font.name = "Times New Roman"
        style.font.size = Pt(size)
        style.font.color.rgb = RGBColor.from_string("183A35") if size > 13 else RGBColor(0, 0, 0)
        style.paragraph_format.space_after = Pt(8)
        style.paragraph_format.line_spacing = 1.15
    markdown = (HERE / "bao-cao.md").read_text().replace("{{ZEN_DEPLOY_URL}}", os.environ.get("ZEN_DEPLOY_URL", "[chưa triển khai – bổ sung URL HTTPS]"))
    pages = markdown.strip().split("\n\n---\n\n")
    contents(doc, pages)
    captions(doc, pages)
    expected = []
    for page in pages:
        for block in page.split("\n\n"):
            if block.startswith("#"):
                heading = doc.add_heading(block.lstrip("# "), 2 if block.startswith("##") else 1)
                heading.paragraph_format.page_break_before = True
            elif SUBHEADING.fullmatch(block):
                doc.add_heading(block.strip("*"), 2)
            elif block.startswith("|"):
                expected.append(report_table(doc, block))
                doc.add_paragraph().paragraph_format.space_after = Pt(4)  # keep the next paragraph off the table
            elif block.startswith("!["):
                figure(doc, block)
            elif block.startswith("```"):
                code = doc.add_paragraph()
                code.paragraph_format.left_indent = Cm(.35)
                code.paragraph_format.line_spacing = Pt(14)
                code._p.get_or_add_pPr().insert(0, parse_xml(f'<w:shd {nsdecls("w")} w:fill="F0F4F3"/>'))
                run = code.add_run("\n".join(block.splitlines()[1:-1]))
                run.font.name = "Liberation Mono"
                run.font.size = Pt(10)
            else:
                paragraph = doc.add_paragraph()
                for index, piece in enumerate(block.split("**")):
                    paragraph.add_run(piece).bold = bool(index % 2)
    doc.save(OUT)
    saved = Document(OUT)
    for table, rows in zip(saved.tables, expected, strict=True):
        for row, values in zip(table.rows, rows, strict=True):
            for cell, value in zip(row.cells, values, strict=True):
                if not value or cell.text != value or not cell._tc.xpath('./w:p/w:r/w:t'):
                    raise ValueError(f"Invalid table cell: {value!r}")
    print(OUT, len(expected), "tables verified; expected pages:", len(pages) + FIRST_PAGE - 1)


if __name__ == "__main__":
    main()
