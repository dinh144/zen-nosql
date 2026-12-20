"""Generate one unsped HoaiMy WAV and subtitle file per shot."""
import concurrent.futures
import os
from pathlib import Path
import re
from shutil import copyfile
import subprocess
import sys
import time

root = Path(__file__).resolve().parent
work = root / ".work"
work.mkdir(exist_ok=True)
parts = re.split(r"^## ([\w-]+) \| (\d+)\s*$", (root / "script.vi.md").read_text(), flags=re.M)
tts = os.environ.get("EDGE_TTS", "edge-tts")

def cached(shot, body):
    wav, srt = (work / (shot + ext) for ext in (".wav", ".srt"))
    if not wav.is_file() or not wav.stat().st_size or not srt.is_file():
        return False
    cues = re.split(r"\n\s*\n", srt.read_text().strip())
    text = " ".join(" ".join(cue.splitlines()[2:]) for cue in cues)
    return text.split() == body.split()

def request(shot, body):
    if cached(shot, body):
        return
    mp3 = work / (shot + ".mp3")
    subtitles = work / (shot + ".srt")
    args = [tts, "--voice", "vi-VN-HoaiMyNeural", "--rate=+0%", "--text",
            body.strip(), "--write-media", str(mp3), "--write-subtitles", str(subtitles)]
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if proxy:
        args += ["--proxy", proxy]
    for delay in (0, 2, 6, 12):
        time.sleep(delay)
        try:
            call = subprocess.run(args, capture_output=True, timeout=75)
        except subprocess.TimeoutExpired:
            continue
        if call.returncode == 0 and mp3.is_file() and mp3.stat().st_size and subtitles.is_file() and subtitles.stat().st_size:
            break
    else:
        raise RuntimeError("HoaiMy request failed for " + shot)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp3), "-ar", "48000",
                    "-ac", "1", str(work / (shot + ".wav"))], check=True)

def render(shot, body):
    if cached(shot, body):
        print(f"{shot} (cached narration)", flush=True)
        return
    # Keep MongoDB paragraphs on the product, search, seller and stock cards.
    proof_slots = (11, 22, 14, 19) if shot == "09-mongo" else ()
    if not proof_slots and shot not in {"03-edits", "05-hold", "06-stripe"}:
        request(shot, body)
    else:
        paragraphs = body.strip().split("\n\n") if proof_slots else re.split(r"(?<=\.)\s+", body.strip())
        if proof_slots and len(paragraphs) != len(proof_slots):
            raise ValueError("MongoDB narration needs four paragraphs")
        offset = 0
        entries = []
        listing = []
        for i, paragraph in enumerate(paragraphs):
            name = f"{shot}-part-{i}"
            request(name, paragraph)
            wav = work / f"{name}.wav"
            ms = round(float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
                       "format=duration", "-of", "csv=p=0", wav])) * 1000)
            if proof_slots:
                seconds = proof_slots[i]
                if ms > seconds * 1000:
                    raise ValueError(f"{name} narration exceeds {seconds}s")
                padded = work / f"{name}-padded.wav"
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-af", "apad", "-t", str(seconds), padded], check=True)
                wav = padded
                ms = seconds * 1000
            listing.append(f"file '{wav}'\n")
            for entry in re.split(r"\n\s*\n", (work / f"{name}.srt").read_text().strip()):
                lines = entry.splitlines()
                def shift(stamp):
                    h, m, s, ms = map(int, re.split(r"[:,]", stamp))
                    at = ((h * 60 + m) * 60 + s) * 1000 + ms + offset
                    return f"{at//3600000:02}:{at//60000%60:02}:{at//1000%60:02},{at%1000:03}"
                entries.append(f"{len(entries)+1}\n" + " --> ".join(map(shift, lines[1].split(" --> "))) + "\n" + "\n".join(lines[2:]))
            offset += ms
        path = work / f"{shot}-voice-list.txt"
        path.write_text("".join(listing))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path,
                        "-c", "copy", work / f"{shot}.wav"], check=True)
        (work / f"{shot}.srt").write_text("\n\n".join(entries) + "\n")
    print(shot, flush=True)

def prepare(shot, body):
    render(shot, body)
    if target := os.environ.get("VIDEO_WORK_DIR"):
        for ext in (".wav", ".srt"):
            name = shot + ext
            copyfile(work / name, Path(target) / name)

with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    for job in [pool.submit(prepare, parts[i], parts[i + 2]) for i in range(1, len(parts), 3) if not sys.argv[1:] or parts[i] in sys.argv[1:]]:
        job.result()
