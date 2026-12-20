"""Assemble 1080p30 footage, timed narration, Vietnamese subtitles and review sheets."""
import concurrent.futures
from pathlib import Path
import json
import os
import re
import subprocess
import textwrap
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent
os.chdir(root)
work = Path(os.environ.get("VIDEO_WORK_DIR", ".work"))
out = Path(os.environ.get("VIDEO_OUT_DIR", "out"))
out.mkdir(exist_ok=True)
live = os.environ.get("VIDEO_TARGET") == "live"
parts = re.split(r"^## ([\w-]+) \| (\d+)\s*$", Path("script.vi.md" if live else "script.fixture.vi.md").read_text(), flags=re.M)
shots = [(parts[i], int(parts[i+1]), parts[i+2]) for i in range(1, len(parts), 3)]

def run(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *map(str, args)], check=True)

def duration(path):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]))

def card(name, title, lines, mono=False):
    im = Image.new("RGB", (1920, 1080), "#17292c")
    draw = ImageDraw.Draw(im)
    font = lambda n: ImageFont.truetype("/usr/share/fonts/noto/NotoSans-Regular.ttf", n)
    draw.text((95,95), "zen  /  NHÓM 14", fill="#8ce1bd", font=font(35))
    y = 178
    for line in textwrap.wrap(title, 52):
        draw.text((95,y), line, fill="white", font=font(62))
        y += 82
    y += 24
    for line in lines:
        draw.text((100,y), line, fill="#d3ebe4", font=font(35 if mono else 42))
        y += 45 if mono else 65
    im.save(work / (name + ".png"))

card("opening", "Xây dựng ứng dụng AI tái tạo góc làm việc từ ảnh theo ngân sách và đặt mua sản phẩm (MongoDB, Next.js)",
     ["Cơ sở dữ liệu phi quan hệ  ·  Nhóm 14", "Thao tác trên bản triển khai AWS với dữ liệu mẫu", "Stripe ở chế độ thử nghiệm · Không thanh toán"] if live else
     ["Cơ sở dữ liệu phi quan hệ  ·  Nhóm 14", "Quay trên cơ sở dữ liệu thử nghiệm cục bộ", "Không có phản hồi mô hình hoặc thanh toán trực tiếp"])
card("10-recap", "Kết quả và giới hạn", ["Ảnh › Hỏi zen › giỏ hàng › giữ hàng › Stripe thử nghiệm",
     "Tìm kiếm: từ khóa và véc-tơ Gemini. Voyage chỉ kiểm tra cục bộ.",
     "Q1: 50 truy vấn cục bộ, không phải số liệu AWS.", "Không nhập thông tin thẻ hoặc thanh toán."] if live else ["Ảnh › danh mục › giỏ hàng › giữ và trả tồn kho",
     "Giả lập: nhận dạng, trợ lý, véc-tơ truy vấn và nhánh ngữ nghĩa.",
     "Q1: phép đo lịch sử cục bộ, không phải số liệu triển khai.", "Không có giao dịch thanh toán."])
mongo = [("product","Document sản phẩm",11),("indexes","Chỉ mục tìm kiếm",8),("fusion","Truy vấn kết hợp",14),
         ("seller","Kế hoạch truy vấn của người bán",14),("inventory","Tồn kho trong giao dịch",19)]
for name, title, seconds in mongo:
    card("proof-" + name, "MongoDB cục bộ  /  " + title, (work / ("mongo-" + name + ".txt")).read_text().splitlines()[:15], True)

if live:
    card("06-stripe", "Stripe Checkout  /  Số tiền thử nghiệm", ["Chỉ chụp vùng số tiền trên trang thanh toán.", "Không nhập thẻ, không thanh toán."])
    with Image.open(work / "06-stripe.png") as background, Image.open(work / "amount.png") as amount:
        width = 580
        background.paste(amount.resize((width, round(width * amount.height / amount.width)), Image.Resampling.LANCZOS), (100, 510))
        background.save(work / "06-stripe.png")

def video(name, source, seconds, still=False, cuts=()):
    opts = ["-loop", "1", "-framerate", "30"] if still else []
    selection = "".join(f",select='not(between(t,{start},{end}))'" for start,end in cuts)
    length = seconds if still else duration(source) - sum(end-start for start,end in cuts)
    filters = (f"fps=30{selection},setpts=N*{seconds/length}/(30*TB),fps=30,"
               f"scale=1920:1080:force_original_aspect_ratio=decrease,"
               f"pad=1920:1080:(ow-iw)/2:(oh-ih)/2,tpad=stop_mode=clone:stop_duration={seconds},setsar=1")
    dst = work / (name + "-video.mp4")
    run("-threads", "2", *opts, "-i", source, "-vf", filters, "-t", seconds, "-an",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22", "-threads", "3", "-pix_fmt", "yuv420p", dst)
    return dst

def concat(paths, dest):
    listing = dest.with_suffix(".txt")
    listing.write_text("".join(f"file '{p.resolve()}'\n" for p in paths))
    run("-f", "concat", "-safe", "0", "-i", listing, "-c", "copy", dest)

def shot_video(shot, limit):
    if live and shot in {"05-hold", "06-stripe"}:
        source = work / "report/checkout.png" if shot == "05-hold" else work / "06-stripe.png"
        return video(shot, source, limit, True)
    if shot == "09-mongo":
        dest = work / "09-mongo-video.mp4"
        concat([video("proof-" + n, work / f"proof-{n}.png", seconds, True) for n,_,seconds in mongo], dest)
        return dest
    if shot == "10-recap":
        return video(shot, work / f"{shot}.png", limit, True)
    source = work / f"{shot}.webm"
    markers = json.loads((work / f"{shot}.json").read_text())
    cuts = [(m["start"]/1000+1.5,m["end"]/1000-.5) for m in markers if m["type"] == "wait" and m["cut"]]
    cuts.insert(0, (0, 1.3 if shot == "02-photo" else .4))  # drop blank frames and the previous page at take start
    if shot == "01-title":
        opening = video("opening", work / "opening.png", 9, True)
        raw = video("guest", source, limit-9, cuts=cuts)
        dest = work / "01-title-video.mp4"
        concat([opening,raw], dest)
        return dest
    return video(shot, source, limit, cuts=cuts)

def timestamp(ms):
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"

def milliseconds(stamp):
    h,m,s,ms = map(int,re.split(r"[:,]",stamp))
    return ((h * 60 + m) * 60 + s) * 1000 + ms

captions = []
offset = 0
audio = []
for shot, secs, body in shots:
    wav = work / f"{shot}.wav"
    if duration(wav) > secs:
        raise SystemExit(f"{shot} narration exceeds {secs}s; change the shot duration")
    target = work / f"{shot}-audio.wav"
    run("-i", wav, "-af", "apad", "-t", secs, "-ar", 48000, "-ac", 1, target)
    audio.append(target)
    entries = re.split(r"\n\s*\n", (work/f"{shot}.srt").read_text().strip())
    previous_end = 0
    for entry in entries:
        lines = entry.splitlines()
        if len(lines) < 3: continue
        start,end = map(milliseconds, lines[1].split(" --> "))
        start = max(start, previous_end)
        previous_end = end
        text = " ".join(lines[2:])
        for source,replacement in [("Renk phiêu-giần","Rank fusion"),("ét-ca-u","SKU"),("Straip","Stripe")]:
            text = text.replace(source,replacement)
        chunks = textwrap.wrap(text, 49, break_long_words=False)
        pages = [chunks[i:i+2] for i in range(0,len(chunks),2)]
        for i,page in enumerate(pages):
            a = offset + start + (end-start)*i//len(pages)
            b = min(offset + secs*1000,offset + start+(end-start)*(i+1)//len(pages))
            if b>a: captions.append(f"{len(captions)+1}\n{timestamp(a)} --> {timestamp(b)}\n" + "\n".join(page))
    offset += secs * 1000
subs = out / "zen-demo.srt"
subs.write_text("\n\n".join(captions)+"\n")
with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
    videos = list(pool.map(lambda shot: shot_video(*shot[:2]), shots))
concat(videos, work / "picture.mp4")
concat(audio, work / "narration.wav")
final_video = out / "zen-demo.mp4"
run("-i", work / "picture.mp4", "-i", work / "narration.wav", "-vf",
    f"subtitles={subs}:force_style='FontName=Noto Sans,FontSize=16,Outline=2,MarginV=12,BorderStyle=3,BackColour=&H60000000'",
    "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", 48000, "-c:a", "aac", "-b:a", "160k",
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", 19, "-threads", 6, "-movflags", "+faststart",
    final_video)
run("-i", final_video, "-vf", "fps=1/10:start_time=0,scale=480:270,tile=5x7:padding=6:margin=6", "-frames:v", 1,
    out / "zen-demo-contact-sheet.jpg")
video_seconds = duration(final_video)
narration_seconds = duration(work / "narration.wav")
if abs(video_seconds - narration_seconds) > 1:
    raise SystemExit("Video and narration durations differ by more than one second")
print(f"Video {video_seconds:.3f}s, narration {narration_seconds:.3f}s")
