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
practice_sessions() {
  dc exec -T postgres psql -XAt -U tutti -d tutti_demo <<'SQL'
SELECT s.id, s.description, s.starts_at, s.status
FROM tutoring_sessions s
WHERE s.description LIKE 'Demo practice:%'
  AND s.student_id = 'f6000000-0000-4000-8000-000000000011'
  AND s.tutor_id = 'f6000000-0000-4000-8000-000000000012'
  AND s.ends_at BETWEEN now() - interval '72 hours' AND now()
  AND s.status = CASE WHEN s.description = 'Demo practice: rate this session'
                      THEN 'COMPLETED' ELSE 'ACCEPTED' END::session_status
  AND NOT EXISTS (SELECT FROM feedback WHERE session_id = s.id)
  AND NOT EXISTS (SELECT FROM attendance_reports WHERE session_id = s.id)
ORDER BY s.id;
SQL
}
practice_sessions > "$scratch/first-sessions"
test "$(wc -l < "$scratch/first-sessions")" -eq 3
bindings > "$scratch/first"
test "$(wc -l < "$scratch/first")" -eq 18
dc up -d init
test "$(docker wait "$(dc ps -aq init)")" = 0
bindings > "$scratch/second"
diff -q "$scratch/first" "$scratch/second"
practice_sessions > "$scratch/second-sessions"
diff -q "$scratch/first-sessions" "$scratch/second-sessions"
