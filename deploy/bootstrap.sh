#!/usr/bin/env bash
set -euo pipefail
source_file=${2:-}
adc_file=${3:-}
cd "$(dirname "$0")"
umask 077

if [[ ${1:-} == --local ]]; then
    export ZEN_STATE=${ZEN_STATE:?Set ZEN_STATE to a private, absolute directory}
    export APP_URL=https://localhost:8443 ZEN_SITE=localhost ZEN_TLS='tls internal'
    export ZEN_HTTP_BIND=127.0.0.1:8080 ZEN_HTTPS_BIND=127.0.0.1:8443
else
    export ZEN_STATE=/opt/zen-state
    export ZEN_SITE=${1:?Provide hostname} APP_URL=https://${1}
    cloud-init status --wait
fi

install -d -m 700 "$ZEN_STATE" "$ZEN_STATE/mongo" "$ZEN_STATE/mongo/search" "$ZEN_STATE/app"
if [[ ${1:-} == --local ]]; then
    python3 runtime-config.py prepare "$ZEN_STATE" "$source_file" "$adc_file"
else
    python3 runtime-config.py prepare "$ZEN_STATE"
fi
if [[ $(id -u) != 1000 ]]; then
    chown -R 1000:1000 "$ZEN_STATE/mongo" "$ZEN_STATE/app" "$ZEN_STATE/seed.json"
fi

export ZEN_MONGOT_CONFIG=mongot.yaml
if [[ -s "$ZEN_STATE/mongo/search/voyage-query" && -s "$ZEN_STATE/mongo/search/voyage-index" ]]; then
    export ZEN_MONGOT_CONFIG=mongot-autoembed.yaml
fi
printf 'ZEN_MONGOT_CONFIG=%s\n' "$ZEN_MONGOT_CONFIG" >> "$ZEN_STATE/flags.env"

compose() { docker compose --env-file "$ZEN_STATE/flags.env" --project-name zen-demo "$@"; }
compose build app
compose up -d mongo
for ((attempt=1; attempt<=60; attempt++)); do
    if compose exec -T mongo mongosh --quiet --eval 'db.runCommand({hello:1}).ok' >/dev/null 2>&1; then
        break
    fi
    sleep 2
done
timeout 90 docker compose --project-name zen-demo exec -T mongo mongosh --quiet --file /opt/zen/mongo-init.js
compose up -d search
for ((attempt=1; attempt<=60; attempt++)); do
    if compose exec -T mongo curl -fsS http://localhost:8080/health >/dev/null 2>&1; then
        break
    fi
    sleep 2
done
compose exec -T mongo curl -fsS http://localhost:8080/health >/dev/null
compose run --rm --no-deps app schema
compose run --rm --no-deps -v "$ZEN_STATE/seed.json:/run/seed.json:ro" app seed
compose run --rm --no-deps app index
for ((attempt=1; attempt<=30; attempt++)); do
    if compose run --rm --no-deps app search >/dev/null 2>&1; then
        break
    fi
    sleep 4
done
compose run --rm --no-deps app search
compose up -d --force-recreate app caddy
