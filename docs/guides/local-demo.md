# Local Tutti demonstration

This setup uses fictional accounts, a disposable PostgreSQL database and a local Keycloak realm that simulates institutional sign-in. The application runs in SSO-only mode. Mailpit captures outgoing demo email locally.

## Start the demo

From the repository root, use Go 1.24+, Node.js 24, npm, Python 3, Docker Engine with Compose v2, PostgreSQL client tools and golang-migrate with PostgreSQL support.

```sh
python3 infra/demo.py setup
npm --prefix frontend ci
```

Setup creates a private, ignored `.env.demo`, starts PostgreSQL, Redis, Keycloak and Mailpit, applies `backend/migrations`, seeds the database, binds synthetic provider accounts and starts the existing Go worker. It uses the dedicated Compose project `tutti-demo`. Run setup again to refresh the next seven days of availability and apply new migrations. Account state, bindings and existing sessions carry over between runs. A fresh demo database also gets one fictional sponsor, thanked at the bottom of every page; an existing one keeps its sponsors ([adding a sponsor](../modules/coordination.md#sponsor-reports-and-acknowledgement-fr21--fr22--nfr5-issue-45)).

In one terminal from the repository root, start the API.

```sh
set -a
. ./.env.demo
set +a
go -C backend run ./cmd/api
```

In a second terminal from the same directory, start Vite.

```sh
set -a
. ./.env.demo
set +a
npm --prefix frontend run dev
```

| Service | Local address |
| --- | --- |
| React app and OIDC callback | http://localhost:5173 |
| Go API | http://127.0.0.1:18080 |
| Keycloak | http://localhost:8180 |
| Mailpit inbox | http://127.0.0.1:8025 |
| PostgreSQL | 127.0.0.1:55432 |
| Redis | 127.0.0.1:56379 |

Open the app using `localhost` so the exact Origin and Keycloak callback match. Use **Sign in with demo Keycloak**. Each fictional Keycloak account uses the generated `DEMO_IDP_PASSWORD` from `.env.demo`. Read it privately.

| Keycloak username | Tutti access |
| --- | --- |
| `tutti-demo-student` | Approved student, shared subject, completed session ready to rate |
| `tutti-demo-tutor` | Approved student and tutor, active offering and upcoming availability |
| `tutti-demo-coordinator` | Coordinator for Tutti Demo Faculty |
| `tutti-demo-pending` | Awaiting enrollment verification |

Use separate browser profiles for simultaneous roles. As the student, find **Demo Software Engineering**, open the tutor profile, choose a time and send a request. As the tutor, open **Teaching**, accept or decline requests and edit availability. For feedback, open **My sessions**, show all sessions and rate the completed demo session. In **Coordinator**, review the pending student, tutor applications, reports, or tutor activity. Open Mailpit to see the email from each action.

To verify four SSO sign-ins and request, acceptance, decline, expiry, cancellation and both tutor-application decision messages, run the following once against a fresh demo. The smoke test writes synthetic records and uses a previously submitted request fixture to exercise actual worker expiry within the test.

```sh
set -a
. ./.env.demo
set +a
(cd frontend && npx playwright install chromium)
node frontend/tests/demo-smoke.mjs
```

## Stop or reset

Stop the Vite and API foreground terminals with Ctrl+C. Stop the demo containers and keep their data.

```sh
python3 infra/demo.py stop
```

To erase the demo database, Keycloak realm and demo inbox, explicitly confirm the dedicated Compose project. The reset checks the PostgreSQL and Keycloak volume labels before deletion.

```sh
python3 infra/demo.py reset --confirm tutti-demo
python3 infra/demo.py setup
```

## Startup checks

- If a port is occupied, identify its listener before starting the demo. The generated configuration uses dedicated API, PostgreSQL and Redis ports. Keep Vite’s public origin at `localhost:5173` and the provider at `localhost:8180`.
- If credentials were changed, reuse the generated secrets that match the existing PostgreSQL and Keycloak volumes. See the reset command for a fresh realm and database.
- If login fails, verify the API and frontend terminals both loaded `.env.demo` and Keycloak is healthy. An existing realm from before the frontend callback was added may need a disposable reset. Tutti and Keycloak hold separate browser sessions, so use a fresh profile to switch roles.
- If Mailpit stays empty, check the worker logs and the outbox counters. The demo SMTP transport connects over the shared worker/Mailpit loopback. [Worker guide](../modules/workers.md)

```sh
docker compose -p tutti-demo --env-file .env.demo -f compose.yaml -f compose.sso.yaml -f compose.demo.yaml --profile workers ps
docker compose -p tutti-demo --env-file .env.demo -f compose.yaml -f compose.sso.yaml -f compose.demo.yaml --profile workers logs --tail 30 worker
```
