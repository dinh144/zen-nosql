#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

capture() {
  node --env-file=.env node_modules/@playwright/test/cli.js test --config video/playwright.config.ts "$@"
}

if [[ ${1:-} != --reshoot ]]; then
  capture "$@"
  exit
fi
shift

out=video/out/reshoot
while (( $# )); do
  case "$1" in
    --studio-route) export VIDEO_STUDIO_ROUTE="${2:?Missing Studio route}"; shift 2 ;;
    --catalogue-route) export VIDEO_CATALOGUE_ROUTE="${2:?Missing catalogue route}"; shift 2 ;;
    --out) out="${2:?Missing output directory}"; shift 2 ;;
    *) echo "Unknown re-shoot option: $1" >&2; exit 2 ;;
  esac
done
mkdir -p video/.work "$out"
out=$(realpath "$out")
exec > >(tee "$out/capture.log") 2>&1

node --env-file=.env --input-type=module <<'JS'
const authority = process.env.MONGODB_URI?.split("://")[1]?.split("/")[0]?.split("@").at(-1);
if (!/^(localhost|127\.0\.0\.1):\d+$/.test(authority ?? "")) throw Error("Use the local demo MongoDB");
if (!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) throw Error("A Stripe test key is required");
for (const role of ["BUYER", "SELLER", "ADMIN"]) {
  if (!process.env[`SEED_${role}_PASSWORD`]) throw Error(`Set SEED_${role}_PASSWORD before capture`);
}
JS
node --env-file=.env deploy/check-search.mjs

scratch=$(mktemp -d)
pids=()
cleanup() {
  if (( ${#pids[@]} )); then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
app="$scratch/app"
export VIDEO_WORK_DIR="$scratch/takes" VIDEO_OUT_DIR="$out"
mkdir "$app" "$VIDEO_WORK_DIR"
python video/voice.py

# A complete dependency tree keeps Turbopack resolution inside this project.
cp -a --reflink=auto app lib public node_modules .env instrumentation.ts next.config.ts \
  next-env.d.ts tsconfig.json package.json pnpm-lock.yaml "$app/"
mkdir -p -m 700 .photos
ln -s "$PWD/.photos" "$app/.photos"

export ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 ZEN_CATALOGUE_QA=1
main_port=${VIDEO_APP_PORT:-4428}
stripe_port=${VIDEO_STRIPE_PORT:-4679}
for port in "$main_port" "$stripe_port"; do
  if ! [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] || (( port > 65535 )); then
    echo "Invalid capture port: $port" >&2
    exit 2
  fi
done
export VIDEO_APP_URL="http://127.0.0.1:$main_port" VIDEO_STRIPE_URL="http://127.0.0.1:$stripe_port"
if [[ "$main_port" == "$stripe_port" ]]; then
  echo "Hold and Stripe capture require separate ports" >&2
  exit 2
fi
for origin in "$VIDEO_APP_URL" "$VIDEO_STRIPE_URL"; do
  if curl --silent --max-time 1 --output /dev/null "$origin"; then
    echo "Capture port is already serving HTTP: $origin" >&2
    exit 1
  fi
done

if ! (cd "$app" && APP_URL="$VIDEO_APP_URL" node node_modules/next/dist/bin/next build) > "$out/build.log" 2>&1; then
  tail -40 "$out/build.log"
  exit 1
fi
(cd "$app" && APP_URL="$VIDEO_APP_URL" STRIPE_SECRET_KEY= STRIPE_WEBHOOK_SECRET= \
  exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port "$main_port") > "$out/next-main.log" 2>&1 &
pids+=("$!")
(cd "$app" && APP_URL="$VIDEO_STRIPE_URL" \
  exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port "$stripe_port") > "$out/next-stripe.log" 2>&1 &
pids+=("$!")
for origin in "$VIDEO_APP_URL" "$VIDEO_STRIPE_URL"; do
  curl --fail --silent --show-error --retry 30 --retry-connrefused --retry-delay 1 --output /dev/null "$origin"
done
for pid in "${pids[@]}"; do
  kill -0 "$pid"
done

capture
node --env-file=.env video/mongo/run.mjs
python video/assemble.py
