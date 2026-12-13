#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
out="$root/dist/submission"
image=mongodb/mongodb-community-server:9.0.9-ubi9

scan() {
  python3 - "$1" <<'PY'
import re
import stat
import sys
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile, is_zipfile

root = Path(sys.argv[1])
if not root.is_dir() or root.is_symlink():
    raise SystemExit("Expected a real submission directory")

blocked = re.compile(r"(^|/)(?:\.env[^/]*|secrets?(?:\.[^/]*)?|keys?|credentials|\.ssh|\.aws)(?:/|$)|\.(?:key|pem|pfx|p12|jks|kdbx|ppk)$|/(?:id_(?:ed25519|rsa|ecdsa|dsa))$", re.I)
credentials = re.compile(rb"\b(?:sk_|sk-ant-|whsec_)[A-Za-z0-9_-]+|mongodb(?:\+srv)?://[^\s/<>\"']+@|-----BEGIN [A-Z ]*PRIVATE KEY-----", re.I)
def reject(name):
    raise SystemExit("Refusing submission containing possible secret in " + name)

for path in sorted(root.rglob("*")):
    name = "/" + path.relative_to(root).as_posix()
    if path.is_symlink() or blocked.search(name):
        reject(name)
    if not path.is_file():
        continue
    if credentials.search(path.read_bytes()):
        reject(name)
    if is_zipfile(path):
        with ZipFile(path) as z:
            for entry in z.infolist():
                member = "/" + entry.filename
                if stat.S_ISLNK(entry.external_attr >> 16) or blocked.search(member):
                    reject(name + "!" + member)
                if not entry.is_dir():
                    data = z.read(entry)
                    if credentials.search(data) or is_zipfile(BytesIO(data)):
                        reject(name + "!" + member)
PY
}

if [[ ${1:-} == --check-only && $# == 2 ]]; then
  scan "$2"
  exit
fi
if (( $# )); then
  echo "Usage: $0 [--check-only DIRECTORY]" >&2
  exit 2
fi

cd "$root"
if [[ -e "$out" || -L "$out" ]]; then
  echo "Move the existing dist/submission directory before rebuilding." >&2
  exit 1
fi
mkdir -p dist
work=$(mktemp -d "$root/dist/.submission.XXXXXX")
db_dir=$(mktemp -d)
cleanup() {
  if [[ -s "$db_dir/mongod.pid" ]]; then
    kill "$(cat "$db_dir/mongod.pid")" 2>/dev/null || true
    for _ in {1..40}; do
      [[ ! -f "$db_dir/mongod.pid" ]] && break
      sleep 0.1
    done
  fi
  if [[ ! -f "$db_dir/mongod.pid" ]]; then rm -rf -- "$db_dir"; fi
  rm -rf -- "$work"
}
trap cleanup EXIT

temp="$work/submission"
mkdir -p "$temp/database/json" "$temp/database/dump" "$db_dir/data"
mkdir -p "$work/report"
cp -- docs/report/{bao-cao.md,build.py,build_slides.py,build_task_sheet.py,cover.docx,huong-dan.md,template.pptx} "$work/report/"
cp -a -- docs/report/img "$work/report/"
python3 -I "$work/report/build.py"
python3 "$work/report/build_slides.py"
python3 "$work/report/build_task_sheet.py"
pandoc "$work/report/huong-dan.md" -o "$temp/Huong-dan-su-dung.docx"
cp -- "$work/report/bao-cao.docx" "$temp/126CPQH02-Nhom14-Bao-cao.docx"
cp -- "$work/report/slides.pptx" "$temp/126CPQH02-Nhom14-Thuyet-trinh.pptx"
cp -- "$work/report/phan-cong-nhiem-vu.docx" "$temp/Phan-cong-nhiem-vu.docx"

mongod_bin=${MONGOD_BIN:-mongod}
if ! command -v "$mongod_bin" >/dev/null; then
  mongod_bin="$HOME/Downloads/csdlpqh/.tools/mongodb-linux-x86_64-ubuntu2404-9.0.9/bin/mongod"
fi
port=${SUBMISSION_MONGO_PORT:-47217}
"$mongod_bin" --bind_ip 127.0.0.1 --port "$port" --dbpath "$db_dir/data" \
  --pidfilepath "$db_dir/mongod.pid" --logpath "$db_dir/mongod.log" --fork
export MONGODB_URI="mongodb://127.0.0.1:$port/?directConnection=true"
unset SEED_PASSWORD SEED_BUYER_PASSWORD SEED_SELLER_PASSWORD SEED_ADMIN_PASSWORD
node lib/schema.ts
node lib/seed.ts
node --input-type=module <<'JS'
import { addSet } from "./lib/checkout.ts";
import { client, products } from "./lib/db.ts";
try {
  const product = await products.findOne({ _id: "P0" });
  if (!product || !(await addSet("U21", product.variants.slice(0, 1)))) {
    throw Error("Could not seed the demo cart");
  }
} finally {
  await client.close();
}
JS

mongo_tool() {
  local tool=$1
  shift
  if command -v "$tool" >/dev/null; then
    "$tool" "$@"
  else
    docker run --rm --network host --user "$(id -u):$(id -g)" \
      --volume "$temp/database:$temp/database" --entrypoint "$tool" "$image" "$@"
  fi
}
for collection in users sellers products inventory carts orders scenes aiUsage; do
  mongo_tool mongoexport --uri "$MONGODB_URI" --db goc --collection "$collection" \
    --jsonArray --out "$temp/database/json/goc.$collection.json"
done
mongo_tool mongodump --uri "$MONGODB_URI" --db goc --out "$temp/database/dump"
cat > "$temp/Lien-ket.txt" <<'LINKS'
Mã nguồn: https://github.com/dinh144/zen-nosql
URL triển khai: …………………………
LINKS
cat > "$temp/Video-demo.txt" <<'VIDEO'
Bổ sung video trình diễn tại đây trước khi nộp.
Luồng trình diễn: bộ mẫu → ảnh → phối bộ → giữ hàng → báo cáo.
VIDEO
cat > "$temp/database/README.txt" <<'DATA'
Database goc được seed riêng cho bài nộp. Không lấy dữ liệu, mật khẩu, phiên đăng nhập hoặc ảnh từ môi trường đang chạy.
JSON được xuất theo collection. Thư mục dump chứa BSON và metadata để phục hồi với mongorestore.
scenes và aiUsage bắt đầu trống. Search indexes và embeddings được tạo sau bằng pnpm index khi đã cấu hình Vertex.
DATA

scan "$temp"
if [[ -e "$out" || -L "$out" ]]; then
  echo "Move the existing dist/submission directory before rebuilding." >&2
  exit 1
fi
mv -- "$temp" "$out"
find "$out" -type f -printf '%P\n' | sort
