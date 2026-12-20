"""Build the report twice: render it, read where each heading and caption landed, rebuild with those page numbers."""

import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import pymupdf

HERE = Path(__file__).resolve().parent
SOFFICE = os.environ.get("SOFFICE", "/opt/libreoffice26.8/program/soffice")


def render(out):
    subprocess.run([sys.executable, HERE / "build.py"], check=True, env=os.environ | {"ZEN_REPORT_OUT": str(out)})
    subprocess.run([SOFFICE, "--headless", "--convert-to", "pdf", "--outdir", out, out / "bao-cao.docx"], check=True, capture_output=True)
    return pymupdf.open(out / "bao-cao.pdf")


def main():
    markdown = (HERE / "bao-cao.md").read_text()
    entries = [h.lstrip("# ") for h in re.findall(r"^#{1,2} .+$", markdown, re.M)]
    entries += re.findall(r"^\*\*(\d+\.\d+\. [^*]+)\*\*$", markdown, re.M)
    entries += re.findall(r"!\[(Hình [\d.]+\. [^\]]+)\]", markdown)
    entries += re.findall(r"^\*\*(Bảng [\d.]+\. [^*]+)\*\*$", markdown, re.M)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        pdf = render(tmp)
        texts = [" ".join(page.get_text().split()) for page in pdf]
        body = next(i for i, t in enumerate(texts) if t.split(" ", 1)[1].startswith("Lời mở đầu"))
        pages = {}
        for entry in entries:
            flat = " ".join(entry.split())
            found = next((i + 1 for i in range(body, len(texts)) if flat in texts[i]), None)
            if found is None:
                raise SystemExit(f"Not found in the rendered body: {entry}")
            pages[entry] = found
        page_map = tmp / "pages.json"
        page_map.write_text(json.dumps(pages, ensure_ascii=False))
        os.environ["ZEN_PAGE_MAP"] = str(page_map)
        out = Path(os.environ.get("ZEN_REPORT_OUT", HERE))
        second = render(out)
        assert second.page_count == pdf.page_count, "page count moved between passes"
    print(len(pages), "entries paginated;", second.page_count, "pages")


if __name__ == "__main__":
    main()
