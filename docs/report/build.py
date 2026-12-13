"""Builds bao-cao.docx: the cover from the previous generated report + bao-cao.md.

    python3 -I build.py

pandoc renders the Markdown with the template as its reference doc (styles, page size, margins);
the template's cover paragraphs, its frame image and its footer are then spliced in front.
Screenshots in docs/demo/ (see SHOTS) replace the <!-- screenshots --> marker when present.
"""

import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
# TODO: Restore the original teacher template when it becomes available.
TEMPLATE = Path.home() / "Downloads" / "csdlpqh" / "bao-cao" / "bao-cao.docx"
OUT = HERE / "bao-cao.docx"

TOPIC = "XÂY DỰNG CỬA HÀNG BỐ TRÍ GÓC LÀM VIỆC ZEN VỚI MONGODB VÀ AI"
COVER_TEXT = {
    "XÂY DỰNG ỨNG DỤNG GHI NHỚ TRỰC QUAN ZEN VỚI MONGODB (VECTOR SEARCH, NEXT.JS)": TOPIC,
    "Đà Nẵng, tháng 11 năm 2026": "Đà Nẵng, tháng 12 năm 2026",
}

SHOTS = [
    ("core.png", "Studio: ảnh bàn làm việc và đề xuất theo ngân sách"),
    ("phone.png", "Giao diện Studio trên điện thoại"),
    ("reserved.png", "Đơn giữ hàng và trạng thái tồn kho"),
]

FONT = "Times New Roman"


def text_of(p: str) -> str:
    return "".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p))


def replace_text(p: str, old: str, new: str) -> str:
    """Puts `new` in the paragraph's first text run and empties the rest (Word splits text across runs)."""
    if old not in text_of(p):
        raise SystemExit(f"cover text not found: {old}")
    full = text_of(p).replace(old, new)
    done = False

    def one(_: re.Match) -> str:
        nonlocal done
        value = "" if done else full
        done = True
        return f'<w:t xml:space="preserve">{value}</w:t>'

    return re.sub(r"<w:t[^>]*>[^<]*</w:t>", one, p)


def reference_doc(tmp: Path) -> Path:
    """The template with report typography: Times New Roman 13, 1.3 line spacing, black headings."""
    work = tmp / "ref"
    with zipfile.ZipFile(TEMPLATE) as z:
        z.extractall(work)
    styles = work / "word" / "styles.xml"
    s = styles.read_text(encoding="utf-8")
    s = re.sub(
        r"<w:docDefaults>.*?</w:docDefaults>",
        f'<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:eastAsia="{FONT}" w:cs="{FONT}"/>'
        '<w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>'
        '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="312" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>',
        s,
        flags=re.S,
    )
    # Heading fonts come from the theme (Cambria, blue): pin them to the body font, black.
    for level, size in (("1", 32), ("2", 28)):
        s = re.sub(
            rf'(<w:style [^>]*w:styleId="Heading{level}".*?<w:rPr>).*?(</w:rPr>)',
            rf'\1<w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:eastAsia="{FONT}" w:cs="{FONT}"/><w:b/><w:bCs/>'
            rf'<w:color w:val="000000"/><w:sz w:val="{size}"/><w:szCs w:val="{size}"/>\2',
            s,
            count=1,
            flags=re.S,
        )
    if 'w:styleId="Heading3"' not in s:
        s = s.replace(
            "</w:styles>",
            '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/>'
            '<w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:unhideWhenUsed/><w:qFormat/>'
            '<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="160" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr>'
            f'<w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}"/><w:b/><w:bCs/><w:i/><w:color w:val="000000"/>'
            '<w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style></w:styles>',
        )
    styles.write_text(s, encoding="utf-8")
    ref = tmp / "reference.docx"
    shutil.make_archive(str(ref.with_suffix("")), "zip", work)
    ref.with_suffix(".zip").rename(ref)
    return ref


def markdown(tmp: Path) -> Path:
    md = (HERE / "bao-cao.md").read_text(encoding="utf-8")
    figures = []
    n = 0
    for name, caption in SHOTS:
        if (HERE.parent / "demo" / name).exists():
            n += 1
            figures.append(f"![Hình 3.{n}. {caption}](../demo/{name}){{width=15cm}}\n")
    md = md.replace("<!-- screenshots -->", "\n".join(figures))
    out = tmp / "bao-cao.md"
    out.write_text(md, encoding="utf-8")
    return out


def main() -> None:
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        ref = reference_doc(tmp)
        body = tmp / "body.docx"
        subprocess.run(
            ["pandoc", str(markdown(tmp)), "-o", str(body), f"--reference-doc={ref}",
             f"--resource-path={HERE}"],
            check=True,
        )

        out = tmp / "out"
        with zipfile.ZipFile(body) as z:
            z.extractall(out)
        with zipfile.ZipFile(TEMPLATE) as z:
            tpl_doc = z.read("word/document.xml").decode("utf-8")
            cover_image = z.read("word/media/cover-frame.jpeg")
            cover_footer = z.read("word/footer-cover.xml")

        # The cover: everything up to and including the paragraph that closes its section.
        tpl_body = tpl_doc[tpl_doc.index("<w:body>") + len("<w:body>") :]
        paras = re.findall(r"<w:p[ >].*?</w:p>|<w:tbl>.*?</w:tbl>", tpl_body, flags=re.S)
        end = next(i for i, p in enumerate(paras) if "<w:sectPr" in p)
        cover = []
        for p in paras[: end + 1]:
            for old, new in COVER_TEXT.items():
                if old in text_of(p):
                    p = replace_text(p, old, new)
            cover.append(p)
        cover_xml = "".join(cover).replace('r:embed="rId8"', 'r:embed="rIdCoverImg"').replace(
            'r:id="rId9"', 'r:id="rIdCoverFtr"'
        )
        cover_xml = re.sub(r'r:(id|embed)="rId8"', r'r:\1="rIdCoverImg"', cover_xml)

        doc_path = out / "word" / "document.xml"
        doc = doc_path.read_text(encoding="utf-8")
        # Preserve Pandoc's namespaces and add the declarations used by the reused cover.
        doc_root = re.search(r"<w:document[^>]*>", doc)
        cover_root = re.search(r"<w:document[^>]*>", tpl_doc)
        assert doc_root and cover_root
        declarations = re.findall(r' (xmlns:[\w-]+)="([^"]+)"', cover_root.group())
        extra = "".join(f' {key}="{uri}"' for key, uri in declarations if f" {key}=" not in doc_root.group())
        doc = doc[:doc_root.end() - 1] + extra + doc[doc_root.end() - 1:]
        doc = doc.replace("<w:body>", "<w:body>" + cover_xml, 1)
        # Report tables get full grid borders.
        borders = (
            "<w:tblBorders>"
            + "".join(
                f'<w:{side} w:val="single" w:sz="4" w:space="0" w:color="000000"/>'
                for side in ("top", "left", "bottom", "right", "insideH", "insideV")
            )
            + "</w:tblBorders>"
        )
        # tblBorders sits after tblStyle/tblW/jc/tblInd and before shd/tblLayout/tblCellMar/tblLook (schema order).
        def bordered(m: re.Match) -> str:
            inner = re.sub(r"<w:tblBorders>.*?</w:tblBorders>", "", m.group(1), flags=re.S)
            later = re.search(r"<w:(shd|tblLayout|tblCellMar|tblLook|tblCaption|tblDescription)\b", inner)
            at = later.start() if later else len(inner)
            return f"<w:tblPr>{inner[:at]}{borders}{inner[at:]}</w:tblPr>"

        doc = re.sub(r"<w:tblPr>(.*?)</w:tblPr>", bordered, doc, flags=re.S)
        doc_path.write_text(doc, encoding="utf-8")

        (out / "word" / "media").mkdir(exist_ok=True)
        (out / "word" / "media" / "cover-frame.jpeg").write_bytes(cover_image)
        (out / "word" / "footer-cover.xml").write_bytes(cover_footer)
        rels_path = out / "word" / "_rels" / "document.xml.rels"
        rels = rels_path.read_text(encoding="utf-8")
        rels = rels.replace(
            "</Relationships>",
            '<Relationship Id="rIdCoverImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/cover-frame.jpeg"/>'
            '<Relationship Id="rIdCoverFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer-cover.xml"/>'
            "</Relationships>",
        )
        rels_path.write_text(rels, encoding="utf-8")
        types_path = out / "[Content_Types].xml"
        types = types_path.read_text(encoding="utf-8")
        if 'Extension="jpeg"' not in types:
            types = types.replace("<Types ", '<Types ', 1).replace(
                "</Types>", '<Default Extension="jpeg" ContentType="image/jpeg"/></Types>'
            )
        types = types.replace(
            "</Types>",
            '<Override PartName="/word/footer-cover.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>',
        )
        types_path.write_text(types, encoding="utf-8")

        # Word refreshes the table of contents (page numbers) when the file opens.
        settings_path = out / "word" / "settings.xml"
        settings = settings_path.read_text(encoding="utf-8")
        if "w:updateFields" not in settings:
            # Schema order: updateFields comes before these (CT_Settings).
            later = re.search(
                r"<(w:hdrShapeDefaults|w:footnotePr|w:endnotePr|w:compat|w:docVars|w:rsids|m:mathPr|w:attachedSchema"
                r"|w:themeFontLang|w:clrSchemeMapping|w:doNotIncludeSubdocsInStats|w:doNotAutoCompressPictures"
                r"|w:forceUpgrade|w:captions|w:readModeInkLockDown|w:smartTagType|w:schemaLibrary|w:shapeDefaults"
                r"|w:doNotEmbedSmartTags|w:decimalSymbol|w:listSeparator)\b",
                settings,
            )
            at = later.start() if later else settings.index("</w:settings>")
            settings = settings[:at] + '<w:updateFields w:val="true"/>' + settings[at:]
            settings_path.write_text(settings, encoding="utf-8")

        OUT.unlink(missing_ok=True)
        with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
            for f in sorted(out.rglob("*")):
                if f.is_file():
                    z.write(f, f.relative_to(out).as_posix())
    print(OUT)


if __name__ == "__main__":
    main()
