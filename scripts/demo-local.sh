#!/usr/bin/env bash
set -euo pipefail

port=4420
export APP_URL="http://127.0.0.1:$port"
export MONGODB_DB=goc_e2e ZEN_TEST_DB=goc_e2e ZEN_TEST_USE_SEEDED_DB=1
export ZEN_E2E_FIXTURE_HAIKU=1 ZEN_CATALOGUE_QA=1 ZEN_INLINE_EDITS=1 ZEN_TEXT_EDITS=1
export ZEN_AUTOEMBED=0 BASELINE_VECTOR='' STRIPE_SECRET_KEY='' STRIPE_WEBHOOK_SECRET=''
export NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production

MONGODB_URI=$(NODE_OPTIONS='' node --env-file=.env -p 'process.env.MONGODB_URI ?? ""')
export MONGODB_URI NODE_OPTIONS='--import=./e2e/haiku-fixture.mjs'

node tests/setup-database.ts
node node_modules/next/dist/bin/next build
printf 'Local fixture demo: %s (Ctrl+C to stop)\n' "$APP_URL"
exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port "$port"
