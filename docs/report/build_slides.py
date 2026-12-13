"""Builds slides.pptx: the presentation for the zen project, in zen's own sumi-e palette.

    /opt/miniconda3/bin/python3 build_slides.py

Outline follows the teacher's slide-bao-cao.pptx (intro, NoSQL, the database, the app, demo, results,
future work). Screenshots in img/ fill the "Giao diện" slides when present.
"""

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

HERE = Path(__file__).resolve().parent
LOGO = HERE.parent / "zen" / "apps" / "web" / "public" / "icon-512.png"
OUT = HERE / "slides.pptx"

INK = RGBColor(0x1A, 0x1A, 0x18)
PAPER = RGBColor(0xF4, 0xF1, 0xEA)
SHEET = RGBColor(0xFB, 0xF9, 0xF4)
HAIR = RGBColor(0xDE, 0xD7, 0xC8)
MUTED = RGBColor(0x6F, 0x6A, 0x5F)
SEAL = RGBColor(0xB2, 0x3A, 0x2F)
HEAD = "Cambria"
BODY = "Calibri"
CODE = "Courier New"

W, H = 13.333, 7.5
MARGIN = 0.6

prs = Presentation()
prs.slide_width = Inches(W)
prs.slide_height = Inches(H)
BLANK = prs.slide_layouts[6]
count = 0


def background(slide, color):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def text(slide, x, y, w, h, runs, size=16, color=INK, font=BODY, bold=False, align=PP_ALIGN.LEFT,
         anchor=MSO_ANCHOR.TOP, spacing=6, name=None):
    """`runs`: a string, or a list of paragraphs; a paragraph is a string or a list of (text, {bold, color, font}) runs."""
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        box.name = name
    frame = box.text_frame
    frame.word_wrap = True
    frame.vertical_anchor = anchor
    for side in ("margin_left", "margin_right", "margin_top", "margin_bottom"):
        setattr(frame, side, 0)
    paragraphs = [runs] if isinstance(runs, str) else runs
    for i, para in enumerate(paragraphs):
        p = frame.paragraphs[0] if i == 0 else frame.add_paragraph()
        p.alignment = align
        p.space_after = Pt(spacing)
        for chunk, style in [(para, {})] if isinstance(para, str) else para:
            r = p.add_run()
            r.text = chunk
            r.font.size = Pt(style.get("size", size))
            r.font.name = style.get("font", font)
            r.font.bold = style.get("bold", bold)
            r.font.italic = style.get("italic", False)
            r.font.color.rgb = style.get("color", color)
    return box


def rect(slide, x, y, w, h, fill: RGBColor | None = SHEET, line: RGBColor | None = HAIR, shape=MSO_SHAPE.RECTANGLE, name=None):
    s = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        s.name = name
    s.shadow.inherit = False
    if fill is None:
        s.fill.background()
    else:
        s.fill.solid()
        s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line
        s.line.width = Pt(0.75)
    return s


def seal(slide, x, y, size=0.26, label=""):
    """zen's vermilion seal: the one accent, stamped before every title."""
    s = rect(slide, x, y, size, size, fill=SEAL, line=None, name="seal")
    if label:
        tf = s.text_frame
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = label
        r.font.size = Pt(size * 40)
        r.font.bold = True
        r.font.name = HEAD
        r.font.color.rgb = SHEET
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    return s


def set_notes(s, value: str):
    frame = s.notes_slide.notes_text_frame
    assert frame is not None
    frame.text = value


def slide(title, notes=""):
    global count
    count += 1
    s = prs.slides.add_slide(BLANK)
    background(s, PAPER)
    seal(s, MARGIN, 0.62)
    text(s, MARGIN + 0.45, 0.45, W - 2 * MARGIN - 0.45, 0.65, title, size=30, font=HEAD, bold=True,
         anchor=MSO_ANCHOR.MIDDLE, name="title")
    text(s, W - MARGIN - 1.0, H - 0.5, 1.0, 0.3, str(count), size=11, color=MUTED, align=PP_ALIGN.RIGHT,
         name="slide number")
    if notes:
        set_notes(s, notes)
    return s


def dark(title, subtitle="", notes=""):
    """Section divider: ink at night, the seal and a big title."""
    global count
    count += 1
    s = prs.slides.add_slide(BLANK)
    background(s, INK)
    seal(s, MARGIN, 3.05, size=0.5, label=subtitle[:1] if subtitle and subtitle[0].isdigit() else "")
    text(s, MARGIN + 0.8, 2.75, W - 2 * MARGIN - 0.8, 1.1, title, size=40, font=HEAD, bold=True, color=PAPER,
         anchor=MSO_ANCHOR.MIDDLE)
    if subtitle and not subtitle[0].isdigit():
        text(s, MARGIN + 0.8, 3.9, W - 2 * MARGIN - 0.8, 0.6, subtitle, size=18, color=HAIR)
    if notes:
        set_notes(s, notes)
    return s


def bullets(s, x, y, w, h, items, size=18):
    paras = []
    for item in items:
        if isinstance(item, tuple):
            head, rest = item
            paras.append([("•  ", {"color": SEAL, "bold": True}), (head, {"bold": True}), (rest, {})])
        else:
            paras.append([("•  ", {"color": SEAL, "bold": True}), (item, {})])
    return text(s, x, y, w, h, paras, size=size, spacing=10)


def card(s, x, y, w, h, head, body, size=15, number=None):
    rect(s, x, y, w, h)
    top = y + 0.22
    if number is not None:
        text(s, x + 0.25, top, 0.6, 0.5, str(number), size=26, font=HEAD, bold=True, color=SEAL)
        top += 0.55
    text(s, x + 0.25, top, w - 0.5, 0.45, head, size=size + 3, font=HEAD, bold=True)
    text(s, x + 0.25, top + 0.5, w - 0.5, h - (top - y) - 0.6, body, size=size, color=MUTED)


def table(s, x, y, w, rows, widths, size=13, row_h=0.42):
    shape = s.shapes.add_table(len(rows), len(rows[0]), Inches(x), Inches(y), Inches(w), Inches(row_h * len(rows)))
    tbl = shape.table
    for i, width in enumerate(widths):
        tbl.columns[i].width = Inches(width)
    for r, row in enumerate(rows):
        tbl.rows[r].height = Inches(row_h)
        for c, value in enumerate(row):
            cell = tbl.cell(r, c)
            cell.fill.solid()
            cell.fill.fore_color.rgb = INK if r == 0 else (SHEET if r % 2 else PAPER)
            cell.margin_left = cell.margin_right = Inches(0.1)
            cell.margin_top = cell.margin_bottom = Inches(0.04)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            tf = cell.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            run = p.add_run()
            run.text = value
            run.font.size = Pt(size)
            run.font.bold = r == 0
            mono = value.startswith("$") or value.startswith("{") or "`" in value
            run.font.name = CODE if mono and r > 0 else BODY
            if mono:
                run.text = value.replace("`", "")
            run.font.color.rgb = PAPER if r == 0 else INK
    return shape


def code(s, x, y, w, h, source, size=12):
    rect(s, x, y, w, h, fill=INK, line=None, name="code")
    text(s, x + 0.3, y + 0.25, w - 0.6, h - 0.5, source.strip("\n").split("\n"), size=size, font=CODE,
         color=PAPER, spacing=0)


def picture(s, path, x, y, w, h):
    """Fits an image inside (x, y, w, h), centred, on a sheet with a hairline."""
    from PIL import Image

    with Image.open(path) as im:
        iw, ih = im.size
    scale = min(w / iw, h / ih)
    pw, ph = iw * scale, ih * scale
    rect(s, x + (w - pw) / 2 - 0.05, y + (h - ph) / 2 - 0.05, pw + 0.1, ph + 0.1)
    s.shapes.add_picture(str(path), Inches(x + (w - pw) / 2), Inches(y + (h - ph) / 2), Inches(pw), Inches(ph))


# 1. Title
count += 1
s = prs.slides.add_slide(BLANK)
background(s, INK)
if LOGO.exists():
    s.shapes.add_picture(str(LOGO), Inches(MARGIN + 0.2), Inches(1.55), Inches(2.6), Inches(2.6))
text(s, 4.0, 1.25, 8.7, 0.5, "CƠ SỞ DỮ LIỆU PHI QUAN HỆ · 126CPQH02", size=14, color=HAIR, bold=True)
text(s, 4.0, 1.8, 8.7, 2.3,
     [[("zen", {"color": SEAL})], "Bộ nhớ trực quan trên MongoDB"],
     size=44, font=HEAD, bold=True, color=PAPER, spacing=4)
text(s, 4.0, 4.05, 8.7, 0.9,
     "Xây dựng ứng dụng ghi nhớ trực quan zen với MongoDB (Vector Search, Next.js)", size=18, color=HAIR)
text(s, 4.0, 5.3, 8.7, 1.2,
     [[("Sinh viên thực hiện: ", {"color": HAIR}), ("Nguyễn Hữu Định", {"bold": True})],
      [("Nhóm 14 · Giảng viên hướng dẫn: ", {"color": HAIR}), ("……………………", {})]],
     size=16, color=PAPER)
set_notes(s, (
    "Chào thầy và các bạn. Em trình bày đề tài zen: một bộ nhớ trực quan, lưu mọi thứ mình muốn giữ và tìm lại "
    "bằng cách mô tả, với tầng dữ liệu viết trên MongoDB 9 cùng Search và Vector Search."))

# 2. Agenda
s = slide("Nội dung trình bày")
for i, (head, body) in enumerate([
    ("Giới thiệu đề tài", "Bài toán và lý do chọn MongoDB"),
    ("Tìm hiểu NoSQL và MongoDB", "Khái niệm, phân loại, Search và Vector Search"),
    ("Thiết kế và ứng dụng zen", "Lược đồ tài liệu, chỉ mục, truy vấn, giao diện"),
    ("Tổng kết", "Kết quả, hạn chế, hướng phát triển"),
]):
    card(s, MARGIN + i * 3.06, 1.75, 2.85, 3.6, head, body, number=f"0{i + 1}")

# 3. Why
s = slide("Lý do chọn đề tài", "Dữ liệu của zen đa hình: mỗi loại thẻ mang những trường riêng.")
text(s, MARGIN, 1.55, 6.0, 1.2,
     "Mỗi ngày ta muốn giữ lại rất nhiều thứ: bài viết, ảnh, công thức, sản phẩm, câu trích dẫn. "
     "zen lưu tất cả thành thẻ và tìm lại bằng cách mô tả: “cái ghế màu cam”, “công thức phở tháng trước”.",
     size=18)
bullets(s, MARGIN, 3.35, 6.0, 3.0, [
    ("16 loại thẻ, ", "mỗi loại một hình dạng: sản phẩm có giá, video có ảnh bìa, PDF có số trang"),
    ("Tìm theo ý nghĩa, ", "không chỉ theo từ khoá: cần vector embedding"),
    ("Dữ liệu cá nhân, ", "chạy hoàn toàn trên máy: không gửi ra ngoài"),
], size=17)
rect(s, 7.2, 1.55, 5.5, 4.9)
text(s, 7.5, 1.8, 4.9, 0.4, "Cùng một collection, khác hình dạng", size=15, bold=True, color=MUTED)
code(s, 7.5, 2.35, 4.9, 3.85, """{ kind: "product",
  title: "Ghế gỗ sồi",
  meta: { price: "2.400.000 ₫" },
  colors: ["#c8743a"] }

{ kind: "video",
  title: "Nấu phở bò",
  meta: { poster: "a1.jpg",
          duration: 612 } }

{ kind: "note",
  note: "Mua sách MongoDB" }""", size=13)

# 4. NoSQL
s = slide("NoSQL là gì")
text(s, MARGIN, 1.5, W - 2 * MARGIN, 0.8,
     "“Not only SQL”: các hệ quản trị không dùng mô hình quan hệ (bảng, khoá ngoại, JOIN) làm mô hình lưu trữ chính.",
     size=18)
for i, (head, body) in enumerate([
    ("Phi quan hệ", "Dữ liệu liên quan lưu cùng nhau, không tách bảng rồi JOIN"),
    ("Lược đồ linh hoạt", "Thêm trường không cần ALTER TABLE"),
    ("Phân tán", "Replication và sharding trên nhiều nút"),
    ("Mở rộng ngang", "Thêm máy thay vì nâng cấp một máy"),
    ("Nhất quán điều chỉnh được", "BASE, chọn mức theo từng thao tác"),
    ("Mã nguồn mở", "MongoDB Community, Redis, Cassandra, Neo4j"),
]):
    col, row = i % 3, i // 3
    card(s, MARGIN + col * 4.1, 2.45 + row * 2.2, 3.9, 2.0, head, body, size=14)

# 5. Kinds
s = slide("Phân loại cơ sở dữ liệu NoSQL")
for i, (head, example, body) in enumerate([
    ("Key-value", "Redis, DynamoDB", "Cặp khoá → giá trị. Bộ đệm, phiên, bộ đếm"),
    ("Column family", "Cassandra, HBase", "Họ cột thưa. Ghi rất nhiều, chuỗi thời gian"),
    ("Document", "MongoDB, CouchDB", "Tài liệu JSON/BSON lồng nhau. Dữ liệu đa hình"),
    ("Graph", "Neo4j", "Đỉnh và cạnh. Mạng xã hội, gợi ý"),
]):
    x = MARGIN + i * 3.06
    rect(s, x, 1.6, 2.85, 3.9, fill=INK if head == "Document" else SHEET, line=None if head == "Document" else HAIR)
    on_dark = head == "Document"
    text(s, x + 0.25, 1.85, 2.4, 0.5, head, size=22, font=HEAD, bold=True, color=PAPER if on_dark else INK)
    text(s, x + 0.25, 2.45, 2.4, 0.4, example, size=14, bold=True, color=SEAL if not on_dark else RGBColor(0xD3, 0x64, 0x5A))
    text(s, x + 0.25, 3.0, 2.4, 2.2, body, size=15, color=HAIR if on_dark else MUTED)
text(s, MARGIN, 5.85, W - 2 * MARGIN, 0.8,
     [[("Cộng thêm: ", {"bold": True}), ("cơ sở dữ liệu vector. MongoDB tích hợp sẵn Vector Search, nên zen chỉ cần ", {}),
       ("một", {"bold": True}), (" cơ sở dữ liệu cho tài liệu, tìm từ khoá và tìm theo ý nghĩa.", {})]], size=16)

# 6. MongoDB
s = slide("MongoDB: tài liệu, collection, replica set")
bullets(s, MARGIN, 1.6, 5.6, 4.8, [
    ("Document: ", "bản ghi BSON, kiểu phong phú (Date, mảng, tài liệu lồng), tối đa 16 MB"),
    ("Collection: ", "nhóm tài liệu, không ép lược đồ; kiểm tra tuỳ chọn bằng $jsonSchema"),
    ("Aggregation pipeline: ", "$match, $group, $lookup, $facet, $graphLookup, $sample"),
    ("Replica set: ", "điều kiện cho transaction nhiều tài liệu, change stream và mongot"),
], size=17)
table(s, 6.6, 1.6, 6.1, [
    ["SQL", "MongoDB"],
    ["Table", "Collection"],
    ["Row", "Document"],
    ["Column", "Field"],
    ["JOIN", "Nhúng tài liệu / $lookup"],
    ["GROUP BY", "$group"],
    ["Khoá ngoại", "Tham chiếu bằng id"],
    ["Transaction", "Transaction trên replica set"],
], [2.4, 3.7], size=15, row_h=0.55)

# 7. Search
s = slide("MongoDB Search và Vector Search")
text(s, MARGIN, 1.5, W - 2 * MARGIN, 0.8,
     "mongot chạy cạnh mongod, đồng bộ qua replica set, xây chỉ mục bằng Apache Lucene. Có trong bản Community từ 2026.",
     size=17)
card(s, MARGIN, 2.45, 3.9, 3.0, "$search", "Toàn văn, xếp hạng BM25, analyzer, tìm mờ, autocomplete")
card(s, MARGIN + 4.1, 2.45, 3.9, 3.0, "$vectorSearch",
     "Láng giềng gần nhất (HNSW) theo cosine, có bộ lọc trước theo user_id, kind")
card(s, MARGIN + 8.2, 2.45, 3.9, 3.0, "Embedding bge-m3",
     "Vector 1024 chiều, đa ngôn ngữ, chạy cục bộ bằng Ollama: hỏi tiếng Việt ra thẻ tiếng Anh")
text(s, MARGIN, 5.8, W - 2 * MARGIN, 0.6,
     [[("Tìm kiếm lai của zen: ", {"bold": True}),
       ("0,65 × điểm ý nghĩa + 0,35 × điểm từ khoá, trên văn bản đã bỏ dấu tiếng Việt.", {})]], size=16)

# 8. Section
dark("Thiết kế và ứng dụng zen", "Lược đồ tài liệu, chỉ mục, truy vấn, giao diện")

# 9. Architecture
s = slide("Kiến trúc hệ thống")
for i, label in enumerate(["Web / PWA", "Tiện ích Chrome", "Android"]):
    rect(s, 1.6 + i * 3.6, 1.55, 3.0, 0.75)
    text(s, 1.6 + i * 3.6, 1.55, 3.0, 0.75, label, size=16, bold=True, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
text(s, MARGIN, 2.35, W - 2 * MARGIN, 0.4, "HTTP + JSON", size=12, color=MUTED, align=PP_ALIGN.CENTER)
rect(s, 1.6, 2.8, 10.2, 0.8, fill=SHEET)
text(s, 1.6, 2.8, 10.2, 0.8,
     [[("Next.js 16 API routes", {"bold": True}), ("   ·   withUser: mọi route trả 401 nếu chưa đăng nhập", {"color": MUTED})]],
     size=16, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
rect(s, 1.6, 3.85, 10.2, 0.8, fill=SHEET)
text(s, 1.6, 3.85, 10.2, 0.8,
     [[("Tầng dữ liệu lib/", {"bold": True}),
       ("   ·   cards, graph, clusters, agent: mọi truy vấn bắt đầu từ { user_id: me, deleted_at: null }", {"color": MUTED})]],
     size=15, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
for x, w, head, body in [
    (1.6, 4.0, "MongoDB 9.0", "replica set rs0 · :27017"),
    (5.8, 3.0, "mongot", "Search + Vector Search"),
    (9.0, 2.8, "Ollama", "bge-m3 · qwen2.5"),
]:
    rect(s, x, 4.9, w, 1.3, fill=INK, line=None)
    text(s, x, 5.0, w, 0.55, head, size=18, font=HEAD, bold=True, color=PAPER, align=PP_ALIGN.CENTER)
    text(s, x, 5.55, w, 0.5, body, size=14, color=HAIR, align=PP_ALIGN.CENTER)

# 10. Collections
s = slide("Từ 16 bảng còn 11 collection")
text(s, MARGIN, 1.55, 3.6, 1.3, [[("16", {"color": MUTED}), (" → ", {"color": MUTED}), ("11", {"color": SEAL})]],
     size=60, font=HEAD, bold=True)
text(s, MARGIN, 2.95, 3.6, 3.2,
     "Bốn bảng nối (card_spaces, card_links, card_entities, card_clusters) và bảng aliases trở thành mảng trong tài liệu.",
     size=16, color=MUTED)
table(s, 4.6, 1.6, 8.1, [
    ["Collection", "Thay cho", "Điểm chính"],
    ["cards", "cards + 3 bảng nối", "space_ids[], links[], entity_ids[], embedding[1024]"],
    ["spaces", "spaces", "query (Smart Space), share_token, parent_id"],
    ["entities", "entities + aliases", "aliases[{alias, folded}] nhúng"],
    ["relations", "relations", "ends[2] cho $graphLookup hai chiều"],
    ["clusters", "clusters + card_clusters", "card_ids[] ghi lại mỗi lần phân cụm"],
    ["usage …", "6 bảng còn lại", "mỗi hàng cũ là một tài liệu"],
], [1.6, 2.6, 3.9], size=13, row_h=0.62)

# 11. Embed or reference
s = slide("Nhúng hay tham chiếu")
for i, (head, body) in enumerate([
    ("Không gian, nối, thực thể → mảng trên thẻ",
     "Đọc cùng thẻ mỗi lần vẽ bảng, số lượng có giới hạn; multikey index trả lời câu hỏi ngược {space_ids: X}"),
    ("Một mối nối ghi ở cả hai thẻ",
     "Ghi trong một transaction; “thẻ được nối” là một truy vấn có chỉ mục, thay cho UNION hai chiều"),
    ("Bí danh nhúng trong thực thể",
     "Không tồn tại độc lập, luôn tra qua thực thể (index aliases.folded)"),
    ("Quan hệ là collection riêng",
     "Số cạnh không giới hạn: mảng không chặn là anti-pattern; duyệt như đồ thị"),
]):
    col, row = i % 2, i // 2
    card(s, MARGIN + col * 6.15, 1.6 + row * 2.45, 5.95, 2.25, head, body, size=15)

# 12. Validation
s = slide("Kiểm tra lược đồ ngay trong MongoDB")
code(s, MARGIN, 1.55, 7.3, 4.95, """const CARD_SCHEMA = { $jsonSchema: {
  bsonType: "object",
  required: ["_id", "user_id", "kind", "tags",
             "colors", "space_ids", "links",
             "created_at", "updated_at"],
  properties: {
    kind:   { enum: [...KINDS] },   // 16 loại
    colors: { bsonType: "array", items: {
              pattern: "^#[0-9a-fA-F]{6}$" } },
    embedding: { bsonType: ["array", "null"] },
    created_at: { bsonType: "date" },
  } } }""", size=14)
bullets(s, 8.25, 1.6, 4.45, 4.9, [
    ("ensureSchema() ", "tạo collection kèm validator, chạy lại an toàn (collMod)"),
    ("Lệnh ghi sai hình dạng ", "bị từ chối: Document failed validation"),
    ("Bất kể ", "chương trình nào gửi lệnh: web, Android hay mongosh"),
], size=16)

# 13. Indexes
s = slide("Chỉ mục")
for i, (num, label) in enumerate([("24", "chỉ mục B-tree"), ("3", "Search / Vector Search"), ("90", "ngày TTL tự dọn")]):
    text(s, MARGIN + i * 4.1, 1.45, 3.9, 1.1, num, size=54, font=HEAD, bold=True, color=SEAL if i == 0 else INK)
    text(s, MARGIN + i * 4.1, 2.5, 3.9, 0.5, label, size=15, color=MUTED)
table(s, MARGIN, 3.25, W - 2 * MARGIN, [
    ["Chỉ mục", "Loại", "Phục vụ"],
    ["{user_id: 1, created_at: -1, _id: -1}", "compound", "bảng thẻ mới nhất trước, phân trang theo khoá"],
    ["{space_ids: 1}, {links: 1}, {entity_ids: 1}", "multikey", "tra ngược thay cho bảng nối"],
    ["{share_token: 1}", "unique, partial", "đường link chia sẻ công khai"],
    ["{day: 1} trên usage", "TTL", "bộ đếm hạn mức tự xoá sau 90 ngày"],
    ["cards_vector: embedding 1024-d cosine", "vectorSearch", "tìm theo ý nghĩa, Same Vibe, phân cụm"],
], [5.0, 2.2, 4.93], size=13, row_h=0.5)

# 14. SQL → MongoDB
s = slide("Từ SQL sang MongoDB")
table(s, MARGIN, 1.5, W - 2 * MARGIN, [
    ["Chức năng", "PostgreSQL", "MongoDB"],
    ["Tìm kiếm lai", "tsvector + ILIKE + pgvector", "$search + $regex + $vectorSearch"],
    ["Không gian kèm số thẻ", "LEFT JOIN … GROUP BY", "$lookup + $size + $filter"],
    ["Xoá không gian", "ON DELETE CASCADE", "transaction: deleteOne + $pull"],
    ["Thống kê", "ba truy vấn con", "$facet + $dateTrunc"],
    ["Serendipity", "ORDER BY random()", "$sample"],
    ["Hạn mức hằng ngày", "INSERT … ON CONFLICT", "findOneAndUpdate + $inc, upsert"],
    ["Hỏi bộ nhớ, 2 bước", "WITH RECURSIVE", "$graphLookup, maxDepth: 1"],
], [3.4, 4.2, 4.53], size=15, row_h=0.62)

# 15. Transaction
s = slide("Transaction: một mối nối có hai đầu")
code(s, MARGIN, 1.55, 7.6, 3.6, """async function linkCards(me, from, to) {
  // cả hai thẻ phải thuộc về người dùng
  if (await cards.countDocuments(
        { _id: { $in: [from, to] }, user_id: me }) < 2) return
  await transaction(async (session) => {
    await cards.updateOne({ _id: from, user_id: me },
      { $addToSet: { links: to } }, { session })
    await cards.updateOne({ _id: to, user_id: me },
      { $addToSet: { links: from } }, { session })
  })
}""", size=13)
bullets(s, 8.55, 1.6, 4.15, 4.6, [
    ("Cùng thành công ", "hoặc cùng huỷ"),
    ("$addToSet: ", "nối hai lần không tạo bản sao"),
    ("Cũng dùng cho: ", "xoá không gian, phân cụm lại, trích thực thể, xoá tài khoản"),
], size=16)

# 16. Features
s = slide("Chức năng chính")
for i, (head, body) in enumerate([
    ("Thu thập", "Dán link, thả ảnh, ghi chú, share sheet Android, tiện ích Chrome, nhập dấu trang"),
    ("Tự làm giàu", "Tiêu đề, giá, tác giả, thẻ tag, OCR, bảng màu, embedding"),
    ("Tìm kiếm", "Từ khoá + ý nghĩa, màu, ngày, #tag, is:loại, site:, -từ"),
    ("Không gian", "Gom tay hoặc Smart Space tự đầy; chia sẻ bằng link"),
    ("Hỏi bộ nhớ", "Câu trả lời trích dẫn thẻ nguồn; đi qua đồ thị thực thể"),
    ("Sở hữu dữ liệu", "Xuất JSON, nhập lại; xoá mềm và khôi phục"),
]):
    col, row = i % 3, i // 3
    card(s, MARGIN + col * 4.1, 1.6 + row * 2.45, 3.9, 2.25, head, body, size=14)

# 17–18. Screens
SHOTS = [("board.png", "Bảng thẻ"), ("card.png", "Chi tiết thẻ"), ("search.png", "Tìm kiếm lai"),
         ("spaces.png", "Không gian"), ("ask.png", "Hỏi bộ nhớ"), ("phone.png", "Trên điện thoại")]
found = [(HERE / "img" / f, label) for f, label in SHOTS if (HERE / "img" / f).exists()]
for start in range(0, len(found), 2):
    s = slide("Giao diện chương trình")
    pair = found[start:start + 2]
    for i, (path, label) in enumerate(pair):
        x = MARGIN + i * 6.15 if len(pair) == 2 else MARGIN + 3.0
        picture(s, path, x, 1.55, 5.95, 4.55)
        text(s, x, 6.25, 5.95, 0.4, label, size=14, color=MUTED, align=PP_ALIGN.CENTER)

# 19. Demo
dark("Demo", "Thêm thẻ · tìm “phở” và “màu cam” · không gian · hỏi bộ nhớ · xem dữ liệu trong MongoDB",
     notes="Kịch bản demo: dán một link, thả một ảnh; tìm 'pho' (không dấu) ra 'phở'; tìm 'màu cam'; "
           "mở một không gian; hỏi bộ nhớ một câu; mở mongosh hoặc MongoDB Compass cho thầy xem collection cards, "
           "các chỉ mục và chỉ mục Vector Search.")

# 20. Tests
s = slide("Kiểm thử")
for i, (num, label) in enumerate([("19", "kiểm thử đơn vị"), ("12", "kiểm thử tích hợp trên replica set thật"), ("0", "lỗi kiểu, lỗi lint")]):
    text(s, MARGIN + i * 4.1, 1.5, 3.9, 1.1, num, size=60, font=HEAD, bold=True, color=SEAL if i == 1 else INK)
    text(s, MARGIN + i * 4.1, 2.65, 3.9, 0.7, label, size=15, color=MUTED)
bullets(s, MARGIN, 3.7, W - 2 * MARGIN, 3.0, [
    "Validator từ chối thẻ sai hình dạng · tìm “ca phe” ra “cà phê”",
    "Mối nối nằm ở cả hai thẻ (transaction) · không gian và $lookup · xoá dây chuyền",
    "$vectorSearch trả về cosine · $graphLookup đi hai bước · cách ly dữ liệu giữa hai người dùng",
], size=16)

# 21. Results
s = slide("Kết quả đạt được")
card(s, MARGIN, 1.6, 5.95, 4.7, "Về lý thuyết",
     "NoSQL, phân loại, định lý CAP. MongoDB: mô hình tài liệu, CRUD, aggregation pipeline, các loại chỉ mục, "
     "$jsonSchema, replica set, transaction, Search và Vector Search. Mẫu thiết kế nhúng và tham chiếu.", size=16)
card(s, MARGIN + 6.15, 1.6, 5.95, 4.7, "Về thực nghiệm",
     "Chuyển toàn bộ tầng dữ liệu zen từ PostgreSQL + pgvector sang MongoDB 9.0 + mongot: 11 collection, "
     "24 chỉ mục B-tree, 3 chỉ mục Search. Giao diện web tiếng Việt, ứng dụng Android, tiện ích trình duyệt; "
     "chạy hoàn toàn trên máy cá nhân.", size=16)

# 22. Future
s = slide("Hướng phát triển")
for i, (head, body) in enumerate([
    ("Change stream", "Đẩy thẻ mới tới mọi thiết bị theo thời gian thực"),
    ("Sharding", "Chia collection cards theo user_id khi số người dùng tăng"),
    ("$rankFusion", "Trộn điểm tìm kiếm lai ngay trong MongoDB"),
    ("Phân cụm tăng dần", "Không tính lại toàn bộ thẻ mỗi lần"),
]):
    col, row = i % 2, i // 2
    card(s, MARGIN + col * 6.15, 1.6 + row * 2.45, 5.95, 2.25, head, body, size=16, number=f"0{i + 1}")

# 23. Thanks
dark("Cảm ơn thầy và các bạn đã theo dõi", "github.com/dinh144/zen")

prs.save(str(OUT))
print(OUT, count, "slides")
