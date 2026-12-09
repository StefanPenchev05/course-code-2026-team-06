# C3 transcript verification · 9 December 2026

The isolated rebuild uses real PostgreSQL, Redis, Keycloak, the Go API, React and the local PDF parser. Source work is on `feature/frontend-rebuild`, based on `b900e8ec9e8ba293b9bfa79b14b39f2f8ced029c`. [Manual demonstration and account instructions](../guides/transcript-verification.md) · [API contract](../openapi/tutoring-lifecycle.yaml) · [Business and storage rules](../modules/tutoring.md#transcript-evidence-c3)

## Executed checks

| Check | Command or entry point | Observed result |
|---|---|---|
| Backend formatting, static checks, race detector and build | `backend/tests/integration/test_docker.ps1` runs `gofmt -l`, `go vet ./...`, `go test -race ./...`, `go build ./...` in Linux | Passed. Native Windows vet, build and Tutoring package tests also passed. |
| Service integration | Same Docker runner, `tests/integration/test_identity.sh -race` | 37 top-level tests passed against disposable PostgreSQL and Redis. Includes actual HTTP middleware, cross-faculty denial, nonexistent/expired sessions, suspended users, history/outbox rollback, conflicting submissions, competing decisions, download during decision and protected history. |
| Migration integrity | `python3 tests/integration/test_schema.py` in the disposable runner | Passed on all 37 tables. Populated 22→23 upgrade preserved legacy applications. Checked wrong uploader, duplicate evidence, inconsistent grade/nullability, out-of-range grade, guarded downgrade, empty rollback and reapplication. |
| PDF processing | `go -C backend test ./internal/tutoring/...` with the pinned Python reader | Real fixtures covered all four findings, exact decimals, lower-than-eligible scores, conflicts, scans, encryption and the page budget. Tests also cover code boundaries, ambiguous names, wrapped labels, cancellation, busy and missing decoders and account changes during parsing. |
| Frontend | `npm --prefix frontend run lint`, `npm --prefix frontend run typecheck`, `npm --prefix frontend test -- --maxWorkers=2`, `npm --prefix frontend run build` | Passed. 337 unit/component tests in 49 files. The worker limit avoids timing contention on this workstation. |
| Browser regression | `npm --prefix frontend run test:e2e` with a migrated, separate `tutti_e2e` database, API and worker | 36 Chromium journeys passed. Covered multipart creation, visible results, invalid and oversized inputs, concurrent submissions, grade validation, PDF download, decisions, retention and live status updates. |
| Simulated institutional sign-in | `node frontend/tests/rebuild-transcripts.mjs --verify` | Three separate Keycloak browser journeys passed. A matching 17.50 application became approved. A declared 18.00 and extracted 16.50 application became approved at the independently confirmed 16.50 with a note. An image-only transcript became rejected with a reason. Invalid and oversized submissions left no pending application. |
| Accessibility | `node frontend/tests/rebuild-transcripts.mjs --accessibility` | The upload form with a selected file and pending mismatch review had zero axe WCAG A/AA findings and no horizontal overflow in light and dark themes at 390 and 1440 px. This is automated Chromium coverage. |
| Contracts and health | `python -m openapi_spec_validator docs/openapi/tutoring-lifecycle.yaml docs/openapi/policy.yaml`, `python -B infra/rebuild_health.py` | Both contracts valid. Demo liveness and readiness returned 200. |

## Live database evidence

The four presentation-independent review examples remain pending, one per extraction result, each with a retained PDF. Three separate browser-verification applications have terminal decisions. A database join verified one corresponding terminal history entry for each and NULL original bytes for all three. The authorized download route returned 404 after each decision. Rerunning the fixture command preserves these states.

## Coverage limits and observations

The standard integration run skipped the opt-in HTTP and WebSocket 200-user loads, external university SMTP and its separate opt-in Keycloak test. Two subprocess entry-point tests skip when invoked outside their parent recovery tests. The C3 Keycloak browser journeys ran separately. The general accessibility suite lacked a flagged-account detail fixture in that run. Physical devices, manual screen readers, OCR and official university transcripts were outside the C3 checks.

During rapid browser navigation the existing public sponsors handler logged intermittent 500 responses. Five consecutive direct requests subsequently returned 200. Transcript and sponsor regression tests passed. The log does not establish a cause.

A real deployment still needs institutional evidence procedures, appeal and hold rules, retention schedules and backup handling approved. Existing downloads and backup copies cannot be recalled by clearing the active database field.
