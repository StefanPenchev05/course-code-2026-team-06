# Tutti Deliverable 2 readiness

Verification date is 29 November 2026. The changes are on `main` as commit
`efdf5e8`, which builds on the merge of PR #102 at `9a55247`.

## Baseline and implementation

PR #102 already supplied React workflows for registration, tutor applications,
discovery, scheduling, feedback, coordinator operations and live invalidation.
The backend already had OIDC callback and session rotation, booking
reservations, notification retry and lease handling, PostgreSQL audit history
and Redis WebSocket fanout. Both were exercised with real disposable services.

| Task | Requirement and use case | Issue | Source and verification |
| --- | --- | --- | --- |
| SSO-only release authentication | FR1, FR23, NFR1, NFR3, UC01 | #65–#67, #69 | [Startup policy](../../backend/internal/bootstrap/authentication.go), [trusted provisioning](../../backend/cmd/oidc-provision/main.go), [Keycloak browser](../../backend/tests/integration/oidc_keycloak_test.go), [onboarding](../../backend/tests/integration/program_change_test.go) |
| Academic program changes | FR2, FR3, FR11, FR15, NFR12, UC02/03/07/11 | #16, #74 | [Identity transaction](../../backend/internal/identity/application/program_change.go), [operator](../../backend/cmd/program-change/main.go), [PostgreSQL tests](../../backend/tests/integration/program_change_test.go) |
| Booking start alignment | FR3, UC03, U01 | #14 | [Decision log](../requirements/requirements-decisions.md) |
| Local SMTP and repeatable demo | FR7, NFR9, NFR11, UC15, D2 C7/C9 | #18, #58, #62 | [Compose overlay](../../compose.demo.yaml), [demo setup](../../infra/demo.py), [seed](../../backend/cmd/seed-demo/main.go), [mail smoke](../../frontend/tests/demo-smoke.mjs) |
| Startup and delivery | NFR11, D2 D3 | #43, #58 | [Quick start](../../README.md), [demo accounts and reset](../guides/local-demo.md) |
| Browser verification | NFR11, UC01–UC16 | #36, #84, #94, #100 | [Browser runner](../../backend/tests/integration/test_browser.sh), [CI workflow](../../.github/workflows/frontend.yml), [coordination](../../frontend/tests/e2e/live-coordination.spec.ts), [lifecycle](../../frontend/tests/e2e/session-lifecycle.spec.ts) |
| Auth and access controls | NFR1–NFR4, UC01, UC11–UC14 | #37–#39, #69 | [Session key isolation](../../backend/internal/identity/infrastructure/redis/session_store.go), [Redis rate limits](../../backend/tests/integration/development_auth_limit_test.go), [auth policy tests](../../backend/internal/bootstrap/authentication_test.go) |
| HTTP concurrency | NFR8, UC02/03 | #40, #63 | [HTTP workload and measurements](../verification/http-load-results.md) |
| Operations | NFR9, NFR10, UC15 | #41, #61 | [Worker monitor](../../backend/internal/bootstrap/worker_monitor.go), [readiness recovery test](../../backend/internal/bootstrap/worker_monitor_test.go), [operational guide](../modules/workers.md) |
| Versioned contracts | NFR11 | #57 | [Identity](../openapi/identity-oidc.yaml), [Catalog](../openapi/catalog.yaml), [tutoring and coordination](../openapi/tutoring-lifecycle.yaml), [private operations](../openapi/operations.yaml) |
| Accessibility and booking steps | NFR6, NFR7, UC01–UC04 | #59 | [Desktop and phone widths](../../frontend/tests/e2e/accessibility.spec.ts), [keyboard-only booking](../../frontend/tests/e2e/keyboard.spec.ts) |

Migration 000019 adds append-only program history with the old and new
program, operator database identity and opaque verified-record reference.
It refuses downgrade while history exists. The program transaction locks the
student account before validating the programs and reuses Tutoring’s
transaction-bound reconciliation. A revalidation or audit failure rolls the
change back. A successful change preserves existing requests, bookings,
qualifications and feedback. Ordinary application users have no route to the
operator command.

The participant no-show flow uses the existing Coordination API from sessions.
It displays the report action after the scheduled end for up to 168 hours.
Coordination enforces participant eligibility and adjudication in PostgreSQL.

## Local verification

| Command | Result |
| --- | --- |
| `go -C backend vet ./...`, `go -C backend test -race ./...`, `go -C backend build ./...` | Passed |
| `bash backend/tests/integration/test_identity.sh -race` | Passed with disposable PostgreSQL and Redis, including WebSocket recovery and business transaction tests |
| `bash backend/tests/integration/test_identity.sh -race -run '^TestDevelopmentAuthenticationRateLimit$'` | Passed. Origin failures, spoofed forwarding headers and shared limits were exercised |
| `python3 backend/tests/integration/test_schema.py` | Passed all 36 tables, concurrency, upgrade, rollback and reapply |
| `python3 backend/tests/integration/test_oidc_keycloak.py` | Passed simulated-provider browser cases. Production issuer and ingress evidence remain external |
| `npm --prefix frontend ci`, `npm --prefix frontend run lint`, `npm --prefix frontend run typecheck`, `npm --prefix frontend test`, `npm --prefix frontend run build` | Passed. Vitest ran 290 tests |
| `bash backend/tests/integration/test_browser.sh` | 34 real-backend Chromium journeys passed, including worker expiry and reconnect. A focused rerun passed three journeys, including the separate 375 px account-detail axe check and no-show form focus |
| `TUTTI_REALTIME_LOAD=1 bash backend/tests/integration/test_identity.sh -run '^TestRealtime200Users$'` | Passed with 200 authenticated users and 210 simultaneous sockets |
| `TUTTI_HTTP_LOAD=1 bash backend/tests/integration/test_identity.sh -run '^TestHTTP200Users$'` | 2,000 measured responses. Zero unexpected errors, 100 expected conflicts and zero responses above two seconds |
| `openapi-spec-validator docs/openapi/*.yaml` with 0.7.2 | All four specifications passed structural validation |
| `python3 infra/demo.py setup`, `python3 infra/demo.py reset --confirm tutti-demo`, `node frontend/tests/demo-smoke.mjs` | Compose resolved and booted. Setup was repeatable and confirmed reset recreated both volumes. Four Keycloak sign-ins and seven notification types passed end to end |

The Docker runtime worker passed `TestNotificationDelivery` using the
repository’s runtime and test stages on an isolated network. The PowerShell
wrapper was unavailable on this host. The equivalent Docker invocation
verified SMTP retry, permanent failure, lease recovery and container delivery.
The native worker also answered loopback liveness, readiness and metrics
against the migrated demo database.

An initial full browser run exposed a race in the expiry test: the WebSocket could remove the navigation link immediately after revocation. The test now opens the protected page before revocation and verifies automatic sign-out and return to the same page.

The default service suite skips the explicitly opt-in loads, Keycloak and
university SMTP tests. It also skips two subprocess entry points at top level.
The parent tests invoke those entry points. Real university SMTP was excluded
because no institutional credentials or live delivery authorization were
available. Hosted CI passed on `efdf5e8` (backend checks, frontend checks,
real-backend Chromium journeys and the Linux backend package).

## Open decisions and handoff

- #14 needs a product decision on the clock grid. The runtime currently validates duration and timing without a mandatory 30-minute start boundary.
- #74 needs the university’s authorization and evidence procedure for cross-faculty transfers. The trusted operator supports verified within-faculty changes.
- #39 and #46/#65–#70 need institutional IdP approval, deployment HTTPS and trust-policy verification. Keep legacy password retirement behind the reviewed rollout.
- #18/#62 require separate institutional SMTP and inbox receipt evidence. #41/#61 need deployed probe and alerting data for the 99% semester availability target.
- #44, #45 and #47 remain optional Release 1 or later work. #42/#60 need the university’s retention approval before destructive cleanup.

Start with the [local demo](../guides/local-demo.md), the [requirements matrix](../requirements/requirements-traceability.md)
and [unresolved decisions](../requirements/requirements-decisions.md) for reviewer handoff.

## Changed files by module

### Identity and academic changes

- [`backend/cmd/oidc-provision/main.go`](../../backend/cmd/oidc-provision/main.go)
- [`backend/cmd/program-change/main.go`](../../backend/cmd/program-change/main.go)
- [`backend/internal/bootstrap/authentication.go`](../../backend/internal/bootstrap/authentication.go)
- [`backend/internal/bootstrap/authentication_test.go`](../../backend/internal/bootstrap/authentication_test.go)
- [`backend/internal/bootstrap/identity.go`](../../backend/internal/bootstrap/identity.go)
- [`backend/internal/bootstrap/program_change.go`](../../backend/internal/bootstrap/program_change.go)
- [`backend/internal/identity/application/oidc_binding.go`](../../backend/internal/identity/application/oidc_binding.go)
- [`backend/internal/identity/application/program_change.go`](../../backend/internal/identity/application/program_change.go)
- [`backend/internal/identity/application/program_change_test.go`](../../backend/internal/identity/application/program_change_test.go)
- [`backend/internal/identity/application/service.go`](../../backend/internal/identity/application/service.go)
- [`backend/internal/identity/infrastructure/postgres/oidc_binding.go`](../../backend/internal/identity/infrastructure/postgres/oidc_binding.go)
- [`backend/internal/identity/infrastructure/postgres/program_change.go`](../../backend/internal/identity/infrastructure/postgres/program_change.go)
- [`backend/internal/identity/infrastructure/postgres/repository.go`](../../backend/internal/identity/infrastructure/postgres/repository.go)
- [`backend/internal/identity/infrastructure/redis/oidc_limit.go`](../../backend/internal/identity/infrastructure/redis/oidc_limit.go)
- [`backend/internal/identity/infrastructure/redis/session_store.go`](../../backend/internal/identity/infrastructure/redis/session_store.go)
- [`backend/internal/identity/interfaces/http/handler.go`](../../backend/internal/identity/interfaces/http/handler.go)
- [`backend/internal/identity/interfaces/http/oidc.go`](../../backend/internal/identity/interfaces/http/oidc.go)
- [`backend/internal/identity/interfaces/http/oidc_test.go`](../../backend/internal/identity/interfaces/http/oidc_test.go)
- [`backend/migrations/000019_student_program_history.down.sql`](../../backend/migrations/000019_student_program_history.down.sql)
- [`backend/migrations/000019_student_program_history.up.sql`](../../backend/migrations/000019_student_program_history.up.sql)

### Worker and monitoring

- [`backend/internal/bootstrap/realtime_monitor.go`](../../backend/internal/bootstrap/realtime_monitor.go)
- [`backend/internal/bootstrap/worker.go`](../../backend/internal/bootstrap/worker.go)
- [`backend/internal/bootstrap/worker_monitor.go`](../../backend/internal/bootstrap/worker_monitor.go)
- [`backend/internal/bootstrap/worker_monitor_test.go`](../../backend/internal/bootstrap/worker_monitor_test.go)
- [`backend/internal/notifications/infrastructure/postgres/delivery.go`](../../backend/internal/notifications/infrastructure/postgres/delivery.go)
- [`backend/ops/notifications.sql`](../../backend/ops/notifications.sql)

### Demo and deployment configuration

- [`.env.example`](../../.env.example)
- [`backend/cmd/seed-demo/availability.sql`](../../backend/cmd/seed-demo/availability.sql)
- [`backend/cmd/seed-demo/main.go`](../../backend/cmd/seed-demo/main.go)
- [`backend/cmd/seed-demo/main_test.go`](../../backend/cmd/seed-demo/main_test.go)
- [`backend/cmd/seed-demo/seed.sql`](../../backend/cmd/seed-demo/seed.sql)
- [`compose.demo.yaml`](../../compose.demo.yaml)
- [`compose.sso.yaml`](../../compose.sso.yaml)
- [`infra/demo.py`](../../infra/demo.py)
- [`infra/keycloak/realm/tutti-demo-realm.json`](../../infra/keycloak/realm/tutti-demo-realm.json)
- [`infra/keycloak/verify.py`](../../infra/keycloak/verify.py)

### React and browser journeys

- [`frontend/src/features/bookings/SessionCard.tsx`](../../frontend/src/features/bookings/SessionCard.tsx)
- [`frontend/src/features/bookings/TutorSessionCard.tsx`](../../frontend/src/features/bookings/TutorSessionCard.tsx)
- [`frontend/src/features/feedback/SessionFeedback.test.tsx`](../../frontend/src/features/feedback/SessionFeedback.test.tsx)
- [`frontend/src/features/noShowReports/ParticipantNoShow.tsx`](../../frontend/src/features/noShowReports/ParticipantNoShow.tsx)
- [`frontend/src/features/noShowReports/api.ts`](../../frontend/src/features/noShowReports/api.ts)
- [`frontend/src/features/noShowReports/index.ts`](../../frontend/src/features/noShowReports/index.ts)
- [`frontend/src/pages/LoginPage.tsx`](../../frontend/src/pages/LoginPage.tsx)
- [`frontend/src/vite-env.d.ts`](../../frontend/src/vite-env.d.ts)
- [`frontend/tests/demo-smoke.mjs`](../../frontend/tests/demo-smoke.mjs)
- [`frontend/tests/e2e/global-setup.ts`](../../frontend/tests/e2e/global-setup.ts)
- [`frontend/tests/e2e/history-fixture.ts`](../../frontend/tests/e2e/history-fixture.ts)
- [`frontend/tests/e2e/live-coordination.spec.ts`](../../frontend/tests/e2e/live-coordination.spec.ts)
- [`frontend/tests/e2e/realtime.spec.ts`](../../frontend/tests/e2e/realtime.spec.ts)
- [`frontend/tests/e2e/session-lifecycle.spec.ts`](../../frontend/tests/e2e/session-lifecycle.spec.ts)
- [`frontend/tests/e2e/session.spec.ts`](../../frontend/tests/e2e/session.spec.ts)
- [`frontend/vite.config.ts`](../../frontend/vite.config.ts)

### Verification and CI

- [`.github/workflows/backend.yml`](../../.github/workflows/backend.yml)
- [`.github/workflows/frontend.yml`](../../.github/workflows/frontend.yml)
- [`backend/tests/integration/development_auth_limit_test.go`](../../backend/tests/integration/development_auth_limit_test.go)
- [`backend/tests/integration/http_load_test.go`](../../backend/tests/integration/http_load_test.go)
- [`backend/tests/integration/keycloak_browser.mjs`](../../backend/tests/integration/keycloak_browser.mjs)
- [`backend/tests/integration/oidc_keycloak_test.go`](../../backend/tests/integration/oidc_keycloak_test.go)
- [`backend/tests/integration/program_change_test.go`](../../backend/tests/integration/program_change_test.go)
- [`backend/tests/integration/realtime_bootstrap_test.go`](../../backend/tests/integration/realtime_bootstrap_test.go)
- [`backend/tests/integration/realtime_load_test.go`](../../backend/tests/integration/realtime_load_test.go)
- [`backend/tests/integration/realtime_process_test.go`](../../backend/tests/integration/realtime_process_test.go)
- [`backend/tests/integration/test_browser.sh`](../../backend/tests/integration/test_browser.sh)
- [`backend/tests/integration/test_schema.py`](../../backend/tests/integration/test_schema.py)

### Versioned API specifications

- [`docs/openapi/catalog.yaml`](../openapi/catalog.yaml)
- [`docs/openapi/identity-oidc.yaml`](../openapi/identity-oidc.yaml)
- [`docs/openapi/operations.yaml`](../openapi/operations.yaml)
- [`docs/openapi/tutoring-lifecycle.yaml`](../openapi/tutoring-lifecycle.yaml)

### Documentation

- [`README.md`](../../README.md)
- [`docs/verification/http-load-results.md`](../verification/http-load-results.md)
- [`docs/modules/identity.md`](../modules/identity.md)
- [`docs/guides/local-demo.md`](../guides/local-demo.md)
- [`docs/modules/realtime.md`](../modules/realtime.md)
- [`docs/requirements/requirements-decisions.md`](../requirements/requirements-decisions.md)
- [`docs/requirements/requirements-traceability.md`](../requirements/requirements-traceability.md)
- [`docs/guides/sso-demo.md`](../guides/sso-demo.md)
- [`docs/modules/tutoring.md`](../modules/tutoring.md)
- [`docs/modules/workers.md`](../modules/workers.md)
- [`frontend/README.md`](../../frontend/README.md)
- [`frontend/tests/e2e/README.md`](../../frontend/tests/e2e/README.md)
