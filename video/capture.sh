#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node --env-file=.env node_modules/@playwright/test/cli.js test --config video/playwright.config.ts "$@"
