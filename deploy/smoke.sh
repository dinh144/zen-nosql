#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
origin=${1:-https://localhost:8443}
[[ $origin =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?$ ]] || { echo 'Supply an HTTPS origin without a path.' >&2; exit 2; }
curl_args=()
if [[ $origin == https://localhost:8443 ]]; then
    ca=$(mktemp)
    trap 'rm -f "$ca"' EXIT
    docker cp zen-demo-caddy-1:/data/caddy/pki/authorities/local/root.crt "$ca"
    curl_args+=(--cacert "$ca")
fi
status=$(curl "${curl_args[@]}" -fsS --retry 4 --retry-connrefused --max-time 20 -o /dev/null -w '%{http_code}' "$origin/")
[[ $status == 200 ]]
headers=$(curl "${curl_args[@]}" -fsS --max-time 20 -D - -o /dev/null "$origin/" | tr -d '\r')
for expected in "Content-Security-Policy: frame-ancestors 'none'" \
    "X-Content-Type-Options: nosniff" "Referrer-Policy: no-referrer" \
    "Strict-Transport-Security: max-age=86400"; do
    grep -Fxiq "$expected" <<< "$headers" || { echo "Missing header $expected" >&2; exit 1; }
done
printf 'HTTPS %s %s\n' "$status" "$origin"
if [[ $origin == https://localhost:8443 ]]; then
    docker exec zen-demo-app-1 node deploy/app.mjs search
else
    ssh "${ZEN_SSH_TARGET:?Set the verified SSH destination}" \
        'sudo docker exec zen-demo-app-1 node deploy/app.mjs search'
fi
node --input-type=module - "$origin" <<'JS'
import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const origin = process.argv[2];
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: origin === 'https://localhost:8443' });
  const page = await context.newPage();
  await page.goto(origin, { timeout: 20000 });
  await page.getByRole('slider').press('End', { timeout: 15000 });
  for (const [flag, control] of [
    ['ZEN_INLINE_EDITS', page.locator('.product .set-edit-controls button').first()],
    ['ZEN_TEXT_EDITS', page.getByRole('button', { name: /^(Đăng nhập để nhờ zen chỉnh bộ sản phẩm|Sign in to ask zen to adjust your set)$/ })],
    ['ZEN_CATALOGUE_QA', page.locator('a[href^="/catalogue"]')],
  ]) {
    if (process.env[flag] === '1') await expect(control).toBeVisible();
    else await expect(control).toHaveCount(0);
    console.log(flag, process.env[flag] === '1' ? 'enabled' : 'disabled');
  }
  await page.getByRole('button', { name: /Thêm cả bộ vào giỏ|Add set to cart/i }).click({ timeout: 15000 });
  await page.locator('[name=email]').fill(randomUUID() + '@example.test', { timeout: 15000 });
  await page.locator('[name=password]').fill(randomUUID(), { timeout: 15000 });
  await page.locator('[value=register]').click({ timeout: 15000 });
  // Stop at the created Stripe Session without logging the session URL.
  await page.route('https://checkout.stripe.com/**', async route => {
    const session = new URL(route.request().url()).pathname.split('/').at(-1);
    await route.fulfill({ body: session.startsWith('cs_test_') ? 'test session created' : 'unexpected session mode' });
  });
  await page.getByRole('button', { name: /Thanh toán thử|Test checkout/i }).click({ timeout: 15000 });
  await page.getByText('test session created', { exact: true }).waitFor({ timeout: 25000 });
  console.log('Stripe Checkout: test session created');
} catch {
  console.error('Assistant or Stripe Checkout smoke failed.');
  process.exitCode = 1;
} finally {
  await browser.close();
}
JS
