#!/usr/bin/env bash
# Run from the repository root. Build and exercise init using isolated volumes.
set -euo pipefail
scratch=$(mktemp -d)
project="tutti-restart-$(date +%s)-$$"
cat > "$scratch/isolated.yaml" <<'YAML'
services:
  postgres:
    ports: !reset []
  mailpit:
    ports: !reset []
YAML
dc() {
  docker compose -p "$project" -f compose.yaml -f compose.override.yaml -f "$scratch/isolated.yaml" "$@"
}
cleanup() {
  dc down --volumes --rmi local
  rm -rf "$scratch"
}
trap cleanup EXIT
dc build init
dc up -d init
test "$(docker wait "$(dc ps -aq init)")" = 0
bindings() {
  dc exec -T postgres psql -XAt -U tutti -d tutti_demo \
    -c 'SELECT id, user_id, issuer, subject FROM oidc_identities ORDER BY id'
}
bindings > "$scratch/first"
test "$(wc -l < "$scratch/first")" -eq 18
dc up -d init
test "$(docker wait "$(dc ps -aq init)")" = 0
bindings > "$scratch/second"
diff -q "$scratch/first" "$scratch/second"
