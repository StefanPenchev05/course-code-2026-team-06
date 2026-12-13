# course-code-2026-team-06

Semester project for Team 6 | Software Engineering (2026). Focused on Agile planning, requirements engineering, and software development.

## Project Overview
- Project name: Tutti (peer tutoring platform)
- Course: Software Engineering (2026)
- Team: Team 6
- Project board: https://github.com/users/StefanPenchev05/projects/11
- Project status: In progress
- Project goal: Create a peer tutoring platform that connects students who need academic help with students who can provide support, while helping coordinators manage participation and course coverage.
- Project timeline: Winter Semester 2026

## Tech Stack
- Backend: Go API and Go worker
- Frontend: React with TypeScript
- Database: PostgreSQL
- Cache / Session Store: Redis
- Containerization: Docker
- CI/CD: GitHub Actions

## Quick start with Docker

From the repository root, run `docker compose up`. Compose starts PostgreSQL, Redis, Keycloak, Mailpit, the Go API, the worker and the frontend. The one-time initializer applies migrations and provisions demo accounts. An `init` exit code of 0 is expected.

Open [Tutti](http://127.0.0.1:5175/login) (`localhost:5175` redirects here before sign-in). Choose university sign-in and use `tutti-demo-student` with the local demo password in `DEMO_IDP_PASSWORD` in `compose.override.yaml`. The Docker demo asks for credentials on each sign-in. Use one of the provisioned demo accounts. Self-registration is disabled in this realm. To end both sessions, click **Log out** in Tutti and confirm **Logout** on the Keycloak page. You will return to Tutti’s `/login` page. The [demo inbox](http://127.0.0.1:8027) is also available locally.

After pulling changes to the initializer or application images, run `docker compose up --build` once. Stop with `docker compose down` to retain the database and realm for the next start.

### Try ratings and attendance

Open **My sessions**, select **All sessions**, and look for the three descriptions beginning with **Demo practice**. Sign in as `tutti-demo-student` to rate the completed session or report the tutor absent on **tutor did not attend**. Sign in as `tutti-demo-tutor` to report the student absent on **student did not attend**. Each no-show report goes to the coordinator for review. Restarting on the same day preserves your submissions.

## Frontend rebuild demo

The student marketplace, teaching calendar and coordinator workspace run with a dedicated local SSO environment. See the [startup and account guide](docs/frontend-rebuild/run.md) and [technical verification](docs/frontend-rebuild/verification.md).

## Running the API and frontend outside Docker

Use Go 1.24+, Node.js 24 and npm, Python 3, Docker with Compose v2, PostgreSQL
client tools, and the PostgreSQL-enabled `migrate` CLI. CI uses PostgreSQL 17,
Redis 8.2 and Playwright Chromium.

From the repository root:

```sh
python3 infra/demo.py setup
npm --prefix frontend ci
```

This creates `.env.demo`, starts PostgreSQL, Redis, Keycloak and Mailpit,
applies the migrations, binds the four fictional accounts and starts the
worker. Start the API and frontend in separate terminals from the repository
root.

```sh
set -a
. ./.env.demo
set +a
go -C backend run ./cmd/api
```

```sh
set -a
. ./.env.demo
set +a
npm --prefix frontend run dev
```

Open the app at [localhost:5173](http://localhost:5173) and Mailpit at
[127.0.0.1:8025](http://127.0.0.1:8025). The API uses port 18080, Keycloak
8180, PostgreSQL 55432 and Redis 56379. The demo guide lists account usernames,
workflow steps and startup fixes. [Local demo guide](docs/guides/local-demo.md)

Stop the two foreground processes with Ctrl+C, then run
`python3 infra/demo.py stop`. To start fresh, run
`python3 infra/demo.py reset --confirm tutti-demo` before running setup again.
Reset erases the disposable demo data. Keycloak simulates institutional SSO.

## Verification

```sh
go -C backend vet ./...
go -C backend test -race ./...
go -C backend build ./...
bash backend/tests/integration/test_identity.sh -race
python3 backend/tests/integration/test_schema.py
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run build
```

The [browser runner](frontend/tests/e2e/README.md) runs real-backend Playwright
journeys against a separate disposable PostgreSQL and Redis instance. The
[OIDC integration guide](docs/modules/identity.md) describes the real Keycloak test,
and the [HTTP load report](docs/verification/http-load-results.md) gives the 200-user command
and measurements. See the [Deliverable 2 evidence](docs/Deliverable_2/deliverable-2-readiness.md)
for the verification status and remaining approvals.

## Documentation

The [documentation map](docs/README.md) lists every document in `docs/`, grouped by folder.

## Team Members
| Name | Role | GitHub | Contributions |
| --- | --- | --- | --- |
| Nicolle Blanco | Frontend + UX & UI | https://github.com/niicolleblnco | UI/UX design, user flows, interface layout, and front-end implementation |
| Anastasiia Shkamerda | Frontend + UX & UI | https://github.com/anstashka | Design consistency, user experience improvements, and front-end development |
| Nikita Tronciu | Database | https://github.com/nikitatronciu001-code | Data modeling, schema design, and persistence layer support |
| Yanislav Velikov | Backend | https://github.com/yani0514 | Backend logic, API development, integration work, and support across the stack |
| Stefan Penchev | Backend + CI/CD + Containerization | https://github.com/StefanPenchev05 | Project coordination, backend/frontend implementation, CI/CD setup, Docker/containerization, and system integration |


<!-- ## Project Details
- Problem statement: Many students struggle to find timely academic support and reliable peers who can help with specific courses. A structured peer tutoring platform helps match needs with available tutors efficiently.
- Target users: Students seeking academic help, students offering tutoring support, and course coordinators managing tutoring coverage.
- Key features: Tutor search and filtering, session booking and scheduling, tutor availability management, user profiles, and coordinator oversight for course coverage.
- Requirements: Users should be able to search for tutors by subject, view availability, request or book sessions, manage appointments, and allow coordinators to monitor tutor participation and coverage.
- Deliverables: Project documentation, project board updates, functional prototype or application, and final team presentation.
- Documentation: [Add links to design docs, architecture notes, or reports] -->

## Peer Tutoring Platform Idea
A system for connecting students who need help with students offering tutoring. Users can search for suitable tutors, request or book sessions, and manage availability, while coordinators oversee tutor participation and course coverage.

## Database

See the [PostgreSQL setup and integration tests](docs/database/implementation.md) for the Tutti schema, local migration commands, and application transaction requirements.

## Identity API

See the [Identity setup and API guide](docs/modules/identity.md) for configuration, endpoints, coordinator activation, and tests.

## Academic Catalog API

See the [Catalog guide](docs/modules/catalog.md) for registration lookups, subject search, and academic eligibility checks.

## Tutoring API

See the [Tutoring guide](docs/modules/tutoring.md) for applications, coordinator review, approved offerings, and tutor discovery.

## CI/CD

The [backend workflow](.github/workflows/backend.yml) runs on pull requests targeting `main`, pushes to `main`, and manual runs. It checks formatting, runs Go vet and race-enabled tests, builds the API, and runs the PostgreSQL and Redis integration suites with disposable databases.

After the checks pass on `main`, download the Linux amd64 delivery archive from the workflow run's **Artifacts** section. The archive contains the `tutti-api`, `tutti-worker` and operator-only `semester-maintenance`, `oidc-provision` and `program-change` executables and the SQL migrations. Artifacts are retained for 14 days. Delivery currently ends at packaging. Deploying requires a target environment with PostgreSQL, Redis, and the [Identity configuration](docs/modules/identity.md).

## Scheduling API

See the [Scheduling guide](docs/modules/scheduling.md) for recurring availability, exceptions, one-off windows, and student-facing free intervals.

See [trusted semester maintenance](docs/guides/semester-maintenance.md) for verified calendar inputs, PowerShell dry-run/apply commands, read-only impact analysis and rollover reconfirmation.

## Real-time updates

The [real-time WebSocket guide](docs/modules/realtime.md) describes the authenticated `GET /ws` gateway and versioned invalidation contract implemented for #85/#86. [Backend delivery](docs/modules/realtime-delivery.md) publishes all six event categories through transactional capture and Redis fanout (#87–#88), including worker expiry. [Realtime operations](docs/modules/realtime-operations.md) documents required deployment namespacing, private metrics, recovery and the opt-in 200-user workload (#89). The React client handles live invalidation, reconnect and resynchronization. The delivery plan is tracked in [#84](https://github.com/StefanPenchev05/course-code-2026-team-06/issues/84): backend issues #85–#89 and frontend issues #90–#94.

Scheduling publication (#87) must use committed events and current recipient/resource authorization; see the exact integration contract in the guide. The [Codex starting brief](docs/archive/codex-realtime-foundation.md) scopes this foundation work. Browser checks for both connected and reconnecting clients are listed in the frontend test guide.

## Background workers

See the [worker guide](docs/modules/workers.md) for expiration polling, SMTP delivery, retries, and Compose setup.

## Coordination API

See the [Coordination guide](docs/modules/coordination.md) for issue reporting/resolution, tutor monitoring, policy cancellation, home-faculty suspension/reinstatement (Issue #25, FR19 / UC14), flagged-user review (Issue #48, FR18 / UC12 / UC16), preserved audit history, attendance decisions, and Windows PowerShell test commands.

## Requirements baseline

See the [current requirements](docs/Deliverable_1/1.3-1.4_user-story_mapping--requirement_analysis.md), [traceability matrix](docs/requirements/requirements-traceability.md) and [decision log](docs/requirements/requirements-decisions.md) for approved scope, implementation evidence and outstanding decisions. The production API requires HTTPS and OIDC. Local password endpoints require explicit loopback development configuration.

## API contracts

Read the v1 [Identity](docs/openapi/identity-oidc.yaml), [Catalog](docs/openapi/catalog.yaml),
[tutoring and coordination](docs/openapi/tutoring-lifecycle.yaml) and
[private operations](docs/openapi/operations.yaml) OpenAPI documents.
