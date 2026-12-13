# Documentation

The documents are grouped by purpose. The code layout is described in the root [README](../README.md) and in [AGENTS.md](../AGENTS.md).

| Folder | What it holds |
| --- | --- |
| [Deliverable_1](Deliverable_1/) | Deliverable 1 report and slides, with the stakeholder, user story, requirement, use-case, domain-model and sequence-diagram documents |
| [Deliverable_2](Deliverable_2/) | Deliverable 2 report (software architecture and MVP) and its readiness checklist |
| [requirements](requirements/) | Requirement decisions made after Deliverable 1 and the traceability matrix |
| [modules](modules/) | How each backend module works: API, rules, storage, real-time events and tests |
| [design-research](design-research/competitive-analysis.md) | Six product comparisons, reference choices, navigation, screen-to-API mapping and visual checks |
| [frontend-rebuild](frontend-rebuild/) | The rebuilt React frontend: which screen uses which API, its verification notes and the proposed transcript-evidence contract |
| [guides](guides/) | How to run the local demo, the local sign-in provider and semester maintenance |
| [verification](verification/) | Load measurements and verification reports for specific issues |
| [database](database/) | PostgreSQL setup, transaction contracts and the schema design |
| [openapi](openapi/) | Versioned OpenAPI contracts, validated in CI |
| [archive](archive/) | Finished task briefs, kept as a record |

## Requirements

- [requirements-decisions.md](requirements/requirements-decisions.md): decisions D01–D22 that changed rules after Deliverable 1, their sources, and the decisions still open.
- [requirements-traceability.md](requirements/requirements-traceability.md): status and evidence for each story, functional and non-functional requirement and use case.

## Modules

- [identity.md](modules/identity.md): accounts, OIDC sign-in, sessions, verification, coordinator activation, suspension and program changes.
- [catalog.md](modules/catalog.md): read-only lookups of faculties, programs and subjects, academic eligibility checks and the tutor semester list.
- [tutoring.md](modules/tutoring.md): tutor applications, coordinator review, approved offerings and tutor discovery.
- [scheduling.md](modules/scheduling.md): availability, session booking, completion and attendance.
- [coordination.md](modules/coordination.md): flagged users, suspension and reinstatement, tutor monitoring, policy cancellation, issues, attendance decisions and audit access.
- [feedback.md](modules/feedback.md): ratings, comments and tutor activity.
- [workers.md](modules/workers.md): the worker process, request expiry, session reminders, automatic completion of ended sessions and e-mail delivery with retries.
- [policy.md](modules/policy.md): the business-rule numbers in one place (D19), the public policy endpoint, the startup check and the agreement test.
- [realtime.md](modules/realtime.md): the WebSocket gateway and the version-1 event contract.
- [realtime-delivery.md](modules/realtime-delivery.md): how events are published through the PostgreSQL outbox and Redis.
- [realtime-operations.md](modules/realtime-operations.md): real-time configuration, monitoring, recovery and the reverse proxy.
- [audit-history.md](modules/audit-history.md): the history each workflow preserves (NFR12) and the retention inventory.

## Frontend

- [implementation-inventory.md](frontend-rebuild/implementation-inventory.md): each screen with the API calls and tests behind it.
- [verification.md](frontend-rebuild/verification.md): how the rebuilt frontend was checked (browsers, accessibility, load and recovery drills).
- [academic-evidence.md](frontend-rebuild/academic-evidence.md): the proposed contract for transcript upload and grade evidence.

## Guides

- [local-demo.md](guides/local-demo.md): start, stop and reset the local demo with its fictional accounts.
- [sso-demo.md](guides/sso-demo.md): the local Keycloak provider that stands in for university sign-in.
- [semester-maintenance.md](guides/semester-maintenance.md): the operator command for semester calendars, impact reports and rollover.

## Verification

- [http-load-results.md](verification/http-load-results.md): HTTP load measurements for NFR8.
- [realtime-load-results.md](verification/realtime-load-results.md): real-time load measurements for issue #89.
- [oidc-authentication-verification.md](verification/oidc-authentication-verification.md): evidence for the OIDC sign-in work in issue #65.
- [semester-api-verification.md](verification/semester-api-verification.md): verification of the tutor semester listing in issue #99.

## Deliverable 2

- [Deliverable_2.pdf](Deliverable_2/Deliverable_2.pdf): the report.
- [deliverable-2-readiness.md](Deliverable_2/deliverable-2-readiness.md): verification status and open decisions for Deliverable 2.

## Database and API contracts

- [implementation.md](database/implementation.md): PostgreSQL setup, migrations and transaction contracts.
- [tutti-schema-v0.3.md](database/tutti-schema-v0.3.md): the approved schema and business rules; [tutti-schema-v0.2.dbml](database/tutti-schema-v0.2.dbml) is the earlier schema.
- [openapi](openapi/): Identity, Catalog, tutoring and coordination, sponsor reports, business-rule policy, and private operations contracts.

## Archive

- [codex-realtime-foundation.md](archive/codex-realtime-foundation.md): the completed Codex brief for the real-time foundation (#85, #86).
