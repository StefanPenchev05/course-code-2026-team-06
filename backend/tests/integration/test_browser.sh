#!/usr/bin/env bash
set -euo pipefail
export TUTTI_TRANSCRIPT_MODE=synthetic-delete-on-decision
cd "$(dirname "$0")/../../.."

: "${E2E_DATABASE_URL:?E2E_DATABASE_URL must point to the disposable tutti_e2e database}"
: "${REDIS_URL:?REDIS_URL must point to the disposable Redis instance}"
if [[ "$E2E_DATABASE_URL" != postgres://*@127.0.0.1:*/tutti_e2e?sslmode=disable ]]; then
    echo "Use a loopback PostgreSQL instance with a separate tutti_e2e database." >&2
    exit 1
fi
export DATABASE_URL="$E2E_DATABASE_URL"
export APP_ENV=development DEVELOPMENT_PASSWORD_AUTH=true OIDC_ENABLED=false
export E2E_BASE_URL="${E2E_BASE_URL:-http://localhost:5173}"
export HTTP_ADDR="${HTTP_ADDR:-127.0.0.1:18081}" PUBLIC_ORIGIN="$E2E_BASE_URL"
export TUTTI_VITE_API_TARGET="http://$HTTP_ADDR" TUTTI_VITE_PORT="${E2E_BASE_URL##*:}"
export VITE_DEV_PASSWORD_LOGIN=true REALTIME_NAMESPACE=tutti-browser-e2e REALTIME_MONITOR_ADDR=
export UNIVERSITY_EMAIL_DOMAINS=example.test ARGON2_MEMORY_KIB=19456 ARGON2_ITERATIONS=2 ARGON2_THREADS=1
export E2E_WORKER=1 WORKER_EXPIRATION_INTERVAL=1s
export SMTP_HOST=127.0.0.1 SMTP_PORT="${E2E_SMTP_PORT:-2525}" SMTP_FROM=e2e@example.test SMTP_TLS_MODE=plain
unset SMTP_PASSWORD SMTP_PASSWORD_FILE SMTP_USERNAME SMTP_CA_FILE

temp=$(mktemp -d)
api_pid=
worker_pid=
cleanup() {
    local result=$?
    if [[ -n "$worker_pid" ]]; then kill "$worker_pid" 2>/dev/null || true; wait "$worker_pid" || true; fi
    if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; wait "$api_pid" || true; fi
    if (( result != 0 )); then
        tail -n 30 "$temp"/api.log "$temp"/worker.log 2>/dev/null || true
    fi
    rm -r "$temp"
}
trap cleanup EXIT
migrate -path backend/migrations -database "$DATABASE_URL" up
go -C backend build -o "$temp/api" ./cmd/api
go -C backend build -o "$temp/worker" ./cmd/worker
"$temp/api" >"$temp/api.log" 2>&1 &
api_pid=$!
"$temp/worker" >"$temp/worker.log" 2>&1 &
worker_pid=$!
for ((attempt=0; attempt<80; attempt++)); do
    if [[ $(curl -s -o /dev/null -w '%{http_code}' "$TUTTI_VITE_API_TARGET/api/v1/auth/me") == 401 ]]; then
        break
    fi
    kill -0 "$api_pid" "$worker_pid" 2>/dev/null
    sleep 0.25
done
(cd frontend && npm run test:e2e -- "$@")
