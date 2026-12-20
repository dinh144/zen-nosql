#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

: "${VIDEO_WORK_DIR:?Set an absolute private directory for footage and logs}"
[[ "$VIDEO_WORK_DIR" = /* ]] || { echo "Use an absolute work directory" >&2; exit 2; }
mkdir -p "$VIDEO_WORK_DIR"
case ${VIDEO_TARGET:-fixture} in
  live) exec env -u NODE_OPTIONS -u DEBUG -u PWDEBUG node video/capture/deployed.mjs "$@" ;;
  fixture|rehearsal) ;;
  *) echo 'Expected fixture, rehearsal or live' >&2; exit 2 ;;
esac
export MONGODB_DB=goc_e2e ZEN_TEST_DB=goc_e2e ZEN_TEST_USE_SEEDED_DB=1
export ZEN_E2E_FIXTURE_HAIKU=1 ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1 ZEN_CATALOGUE_QA=1
export ZEN_AUTOEMBED=0 NEXT_TELEMETRY_DISABLED=1
export STRIPE_SECRET_KEY= STRIPE_WEBHOOK_SECRET=
export VIDEO_APP_URL=http://127.0.0.1:4428 VIDEO_STRIPE_URL=http://127.0.0.1:4679

export NODE_OPTIONS="--import=$PWD/video/capture/fixture.mjs"
fixture=(node --env-file=.env)
BASELINE_VECTOR=$("${fixture[@]}" --input-type=module -e '
  const { client, products, db } = await import("./lib/db.ts");
  try {
    if (db.databaseName !== "goc_e2e") throw Error("Use the isolated test database");
    const indexes = await products.listSearchIndexes().toArray();
    if (indexes.some(index => index.name === "semantic")) throw Error("The video fixture must not contain a real semantic index");
    const sample = await products.findOne({ _id: "P4" }, { projection: { embedding2: 1 } });
    if (sample?.embedding2?.length !== 768 || !sample.embedding2.every(Number.isFinite)) throw Error("Missing local P4 fixture vector");
    console.log(JSON.stringify(sample.embedding2));
  } finally { await client.close(); }
')
[[ -n "$BASELINE_VECTOR" ]]
export BASELINE_VECTOR
"${fixture[@]}" tests/setup-database.ts

for origin in "$VIDEO_APP_URL" "$VIDEO_STRIPE_URL"; do
  if curl --noproxy '*' --silent --max-time 1 --output /dev/null "$origin"; then
    echo "Capture port is already in use: $origin" >&2; exit 1
  fi
done

APP_URL="$VIDEO_APP_URL" "${fixture[@]}" node_modules/next/dist/bin/next build > "$VIDEO_WORK_DIR/build.log" 2>&1
pids=()
cleanup() {
  if (( ${#pids[@]} )); then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
semantic_fixture=1
if [[ ${VIDEO_TARGET:-fixture} == rehearsal ]]; then semantic_fixture=0; fi
APP_URL="$VIDEO_APP_URL" ZEN_AUTOEMBED=$semantic_fixture "${fixture[@]}" node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4428 > "$VIDEO_WORK_DIR/next-main.log" 2>&1 &
pids+=("$!")
APP_URL="$VIDEO_STRIPE_URL" STRIPE_SECRET_KEY=sk_test_fixture "${fixture[@]}" node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4679 > "$VIDEO_WORK_DIR/next-stripe.log" 2>&1 &
pids+=("$!")
for origin in "$VIDEO_APP_URL" "$VIDEO_STRIPE_URL"; do
  curl --noproxy '*' --fail --silent --retry 30 --retry-connrefused --retry-delay 1 --output /dev/null "$origin"
done
kill -0 "${pids[@]}"

if [[ ${VIDEO_TARGET:-fixture} == rehearsal ]]; then
  "${fixture[@]}" video/capture/deployed.mjs "$@"
  exit
fi
"${fixture[@]}" node_modules/@playwright/test/cli.js test --config video/playwright.config.ts "$@"
"${fixture[@]}" video/mongo/run.mjs
