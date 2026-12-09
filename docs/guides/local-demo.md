# Local Tutti demonstration

The demo runs Tutti on your computer in SSO-only mode. A local Keycloak stands in for the university sign-in, Mailpit catches every e-mail, and all data is fictional: the faculties carry the University of Luxembourg's names, while programs, subjects, people and sessions are invented. Students are not registered through a sign-up form: the seed imports them, and the trusted provisioning command (`oidc-provision`) connects each one to its Keycloak user, as university provisioning would do.

There are two ways to run the same demo data:

- **Docker quick start:** one command builds and starts everything, on port 5175.
- **Local launcher** (`infra/rebuild.py`): runs the API and the React app on your machine, on port 5174. Use it while developing or when you run the scenario scripts.

Both use the same base data, the same large catalog and the same demo accounts. They keep separate databases and passwords.

## Docker quick start

Install Docker with Compose v2 (with `!override` support). From the repository root:

```sh
docker compose up --build
```

Compose starts PostgreSQL, Redis, Keycloak, Mailpit, the Go API, the worker and the React app. The one-time `init` container applies the migrations, loads the base data and the large catalog, and connects the demo accounts. Its exit code 0 is expected.

Open **http://127.0.0.1:5175/login** and choose university sign-in. Every demo account uses the password in `DEMO_IDP_PASSWORD` in `compose.override.yaml`. The Docker demo asks for the password on each sign-in. **Log out** in Tutti, then confirm **Logout** on the Keycloak page, to end both sessions.

| Service | Address |
| --- | --- |
| React app and sign-in callback | http://127.0.0.1:5175 |
| Keycloak / Mailpit inbox | http://127.0.0.1:8182 / http://127.0.0.1:8027 |

Stop with `docker compose down`; the data stays for the next start. After pulling changes to the application or the initializer, run `docker compose up --build` once. To start from scratch, erase the demo volumes with `docker compose down --volumes` and start again.

## Local launcher

Install Go 1.24 or newer, Node.js 24 with npm, Python 3, Docker with Compose v2 (with `!override` support) and the PostgreSQL-enabled `migrate` command of golang-migrate. Run everything from the repository root. On Windows use `python`; on Linux and macOS use `python3`.

```sh
python infra/rebuild.py setup
python infra/rebuild.py large
npm --prefix frontend ci
```

Then start the API and the React app, each in its own terminal:

```sh
python infra/rebuild.py api
python infra/rebuild.py web
```

Open **http://127.0.0.1:5174/login** and choose **Sign in with demo Keycloak**. Use exactly this address, not `localhost`, so the browser origin, the session cookie and the sign-in callback agree.

`setup` starts PostgreSQL, Redis, Keycloak and Mailpit in the Compose project `tutti-rebuild`, applies the migrations, loads the base data, connects the four base accounts and starts the worker. Running it again applies new migrations and refreshes the coming week of free times; existing data stays. `large` adds the bigger catalog: three faculties, nine programs, 147 students, 29 tutors, a previous semester with 399 completed sessions, attendance and problem-report histories, and five more accounts. `transcripts` connects the accounts of the transcript demo (see below).

| Service | Address |
| --- | --- |
| React app and sign-in callback | http://127.0.0.1:5174 |
| Go API / private readiness | 127.0.0.1:18180 / 127.0.0.1:19091 |
| Keycloak / Mailpit inbox | http://127.0.0.1:8181 / http://127.0.0.1:8026 |
| PostgreSQL / Redis | 127.0.0.1:15433 / 127.0.0.1:16380 |

The launcher keeps its generated passwords in a private folder: `%LOCALAPPDATA%\TuttiDemo\rebuild` on Windows, `~/.local/share/TuttiDemo/rebuild` elsewhere. All accounts share one generated password. Read it in a private terminal:

```powershell
(Get-Content -Raw "$env:LOCALAPPDATA\TuttiDemo\rebuild\environment.json" | ConvertFrom-Json).password
```

```sh
python3 -c 'import json,pathlib; print(json.loads((pathlib.Path.home()/".local/share/TuttiDemo/rebuild/environment.json").read_text())["password"])'
```

## Demo accounts

| Keycloak username | Tutti account |
| --- | --- |
| `tutti-demo-student` | Student of the Master in Data Science. Finds tutors, books, manages sessions and rates a completed session |
| `tutti-demo-tutor` | Bachelor in Computer Science student who tutors Software Engineering. Answers requests, publishes free time and sees teaching activity; can also book as a learner |
| `tutti-demo-pending` | Student whose enrollment the faculty has not checked yet |
| `tutti-demo-coordinator` | Coordinator of the Faculty of Science, Technology and Medicine: enrollments, tutor applications and transcripts, no-show and problem reports, flagged accounts, tutor monitoring and sponsor reports |
| `tutti-demo-arts`, `tutti-demo-science` | Coordinators of the Faculty of Humanities, Education and Social Sciences and of the Faculty of Law, Economics and Finance (large catalog) |
| `tutti-demo-applicant` | Student with a pending tutor application for Software Engineering (large catalog) |
| `tutti-demo-discipline` | Learner with two confirmed no-shows and a semester flag (large catalog) |
| `tutti-demo-suspended` | Suspended account; sign-in is refused (large catalog and the scenario script below) |
| `tutti-demo-c3-…` | Applicants of the transcript demo; see the [transcript guide](transcript-verification.md) |

Use a separate browser profile for each account you want signed in at the same time.

## Things to try

- **Find a tutor.** Sign in as `tutti-demo-student` and open **Find a tutor**. Browse **Faculty of Humanities, Education and Social Sciences → Bachelor → Bachelor in Psychology → Software Engineering** for that program's tutors. Open a tutor and use **Back to search** to restore the selection. Choose **Search by subject** and enter `Software Engineering` to see tutors from every faculty. Only subjects of the student's own program are offered (decision D03); a program that shares no subject says so instead of offering a dead end. On a phone, **Edit academic filters** opens the selection in a drawer.
- **Book and answer.** On a tutor profile, the date strip opens on a day with a bookable start when one exists. Select a free time, send the request, and as `tutti-demo-tutor` accept it under **Teaching**. **Choose another time** returns to the calendar and keeps the draft. Mailpit shows the e-mails of each step, and both browsers update live.
- **Calendars.** Under **Availability**, use **Day** or **Week** to see the published windows; turn on **Show session reservations** to see pending and confirmed sessions. A window with a booking cannot be removed. **My sessions** and **Teaching** show a session calendar above their lists, and coordinators see the same layout in the tutor directory.
- **Completion and feedback.** When an accepted session's end has passed, the worker marks it completed on its own (decision D21) unless a no-show or problem report holds it. The student then rates it under **My sessions**; the base data already has one completed session ready to rate.
- **Transcripts.** Follow the [transcript guide](transcript-verification.md) to upload a synthetic transcript and review it as the coordinator.
- **Coordination.** As `tutti-demo-coordinator`, review the pending student, the tutor applications, the no-show report waiting in the attendance inbox and the sponsor report of the **Previous semester**.

## Scenario and review scripts

These optional scripts drive the local launcher's demo with Playwright. Install Chromium once with `npx --prefix frontend playwright install chromium`, start `api` and `web`, then run:

- `node frontend/tests/rebuild-scenarios.mjs` signs in every account and creates the booking, suspension and sponsor-report scenarios on a fresh `large` demo.
- `node frontend/tests/rebuild-booking.mjs` books on a phone-sized screen with two roles, cancels again and checks the e-mails in Mailpit.
- `node frontend/tests/rebuild-review.mjs` visits each role's pages, checks the academic filters and saves screenshots in the private folder above. It accepts `firefox` or `webkit` to run the learner pages in that browser, and `--layout` to check the layouts at several widths.
- `node frontend/tests/rebuild-transcripts.mjs` creates the transcript examples; see the [transcript guide](transcript-verification.md).

Tutti limits how often a sign-in can start (10 per minute from one address), so allow a minute between scripts.

## Stop, reset and update

Stop `api` and `web` with Ctrl+C, then stop the containers. Their data stays:

```sh
python infra/rebuild.py stop
```

To start from scratch, erase the demo database, the Keycloak realm and the inbox, then set up again. The generated password stays the same.

```sh
python infra/rebuild.py reset --confirm tutti-rebuild
python infra/rebuild.py setup
python infra/rebuild.py large
```

`setup` and `large` never overwrite existing demo data, so reset once after pulling changes to the demo data, such as new catalog names. With Docker, use `docker compose down --volumes` instead.

The earlier demo on port 5173 (Compose project `tutti-demo`, `.env.demo`) was removed. `infra/demo.py` now only holds helpers shared by `infra/rebuild.py` and the Docker initializer. If you still have the old containers, you can delete them in Docker Desktop.

## Checks and troubleshooting

- **A port is taken.** Find the program listening on it before starting the demo; the launcher's addresses are fixed in `infra/rebuild.py`, Docker's in `compose.override.yaml`.
- **Sign-in fails.** Open the exact address above (`127.0.0.1`, not `localhost`), and start the API and the app through the launcher so both use its settings. Tutti and Keycloak keep separate browser sessions, so use a fresh browser profile to switch roles.
- **Mailpit stays empty.** Read the worker's log with `docker logs --tail 30 tutti-rebuild-worker-1`. The [worker guide](../modules/workers.md) explains the delivery counters.
- **API health.** `python infra/rebuild_health.py --samples 10` prints timestamped status codes and latency from the API's private readiness address. `python infra/rebuild_health.py --redis-drill` briefly pauses Redis during an idle period and checks that the API recovers.
