#!/usr/bin/env bash
set -euo pipefail
builder=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/package-submission.sh
fixture=$(mktemp -d)
trap 'rm -rf -- "$fixture"' EXIT

reject() {
  if "$builder" --check-only "$fixture" >/dev/null 2>&1; then
    echo "Scanner accepted $1" >&2
    exit 1
  fi
  printf 'Rejected %s\n' "$1"
}

printf 'Demo accounts use local passwords.\n' > "$fixture/guide.txt"
"$builder" --check-only "$fixture"
for name in .env .env.local secrets sample.pem id_ed25519; do
  if [[ $name == secrets ]]; then
    mkdir "$fixture/$name"
  else
    touch "$fixture/$name"
  fi
  reject "$name"
  rm -rf -- "$fixture/$name"
done
for value in sk_example_canary sk-ant-api03-example-canary whsec_example_canary mongodb+srv://demo:example@invalid.test; do
  printf '%s\n' "$value" > "$fixture/content.txt"
  reject "credential pattern"
  rm -- "$fixture/content.txt"
done
for value in whsec_example_canary sk-ant-api03-example-canary; do
  python3 - "$fixture" "$value" <<'PY'
import sys
from pathlib import Path
from zipfile import ZipFile
with ZipFile(Path(sys.argv[1]) / "report.docx", "w") as z:
    z.writestr("word/document.xml", f"<document>{sys.argv[2]}</document>")
PY
  reject "credential inside DOCX"
  rm -- "$fixture/report.docx"
done
ln -s guide.txt "$fixture/symlink.txt"
reject "symbolic link"
rm -- "$fixture/symlink.txt"
"$builder" --check-only "$fixture"
echo "Secret guard tests passed"
