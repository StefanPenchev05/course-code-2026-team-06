# Run the Tutti frontend rebuild

Open **http://127.0.0.1:5174/login** and choose **Sign in with demo Keycloak**. Use this exact host so the browser origin, session cookie and provider callback agree. The original demonstration uses localhost on port 5173. Both development servers watch the same source checkout. Their application data, session storage, email capture and identity providers run separately.

## Try academic discovery

Sign in as `tutti-demo-student` and open **Find a tutor**. Select **Arts and Society**, **Bachelor**, **Communication**, then **Demo Software Engineering**. The results show eligible tutors from that program. Open a tutor and use **Back to search** to restore the selection. On a phone, **Edit academic filters** opens the selected context in a drawer. Choose **Done** or press Escape to return to the results with keyboard focus on the same button.

Choose **Search by subject** and enter `TUTTI-DEMO` to see eligible tutors across faculties for the same subject. A coordinator's tutor directory uses the coordinator's assigned faculty. A tutor application lists the applicant's own program subjects.

## Try scheduling

On a tutor profile, the date strip opens on a day with a bookable start when one exists. Select a free window to start an Introduction request. The length and possible starts come from the booking policy. **Choose another time** returns to the calendar and keeps the draft for that tutor.

Under **Availability**, use **Day** or **Week** to see published windows on the time axis. Turn on **Show session reservations** to see your pending and confirmed sessions. Select an entry to focus its details. A protected window identifies the booking and keeps its removal control unavailable. **My sessions** and **Teaching** offer a session calendar above their agendas. Coordinators can inspect the same time-grid layout in the tutor directory.

## Choose a demonstration account

| Username | Workflow |
| --- | --- |
| `tutti-demo-student` | Find tutors across eligible programs, book, manage sessions and rate a completed session |
| `tutti-demo-tutor` | Respond to requests, publish availability and review teaching activity. Also has learner access |
| `tutti-demo-pending` | View enrollment verification state |
| `tutti-demo-coordinator` | Review Demo Faculty applications, attendance, oversight and sponsor reports |
| `tutti-demo-arts`, `tutti-demo-science` | Review records in Arts and Society or Science and Design |
| `tutti-demo-applicant` | View a pending subject qualification |
| `tutti-demo-discipline` | Learner with confirmed disciplinary history |
| `tutti-demo-suspended` | Exercise sign-in denial after a home-faculty suspension |

Use separate browser profiles for simultaneous accounts. The rebuild shares one locally generated demonstration password among these fictional provider identities. Read only the password in a private terminal.

**PowerShell**

```powershell
(Get-Content -Raw "$env:LOCALAPPDATA\TuttiDemo\rebuild\environment.json" | ConvertFrom-Json).password
```

**Linux**

```sh
python3 -c 'import json,pathlib; print(json.loads((pathlib.Path.home()/".local/share/TuttiDemo/rebuild/environment.json").read_text())["password"])'
```

The original port-5173 accounts use the separate `DEMO_IDP_PASSWORD` in the repository's ignored `.env.demo`. In PowerShell, display just that value with `((Select-String -LiteralPath .env.demo -Pattern '^DEMO_IDP_PASSWORD=').Line -split '=', 2)[1].Trim("'")`.

## Start from the existing repository

Install the tools in the [local demo prerequisites](../guides/local-demo.md), including Docker Compose v2 with `!override` support, Go, Node 24, Python, and the PostgreSQL-enabled `migrate` executable. On this Windows machine, the demo's portable Node and migrate executables are under `%LOCALAPPDATA%\TuttiDemo\tools`. Add their directories to PATH when starting from a fresh terminal.

```powershell
$env:Path = "$env:LOCALAPPDATA\TuttiDemo\tools\node-v24.23.0-win-x64;$env:LOCALAPPDATA\TuttiDemo\tools\bin;$env:Path"
python infra/rebuild.py setup
python infra/rebuild.py large
```

For the synthetic transcript upload and coordinator verification workflow, follow the [C3 demo guide](../guides/transcript-verification.md). It covers the parser dependency, additional identities, PDFs and the Keycloak browser check.

Run `npm --prefix frontend ci` once before starting Vite on a fresh machine. Start `python infra/rebuild.py api` and `python infra/rebuild.py web` in separate terminals. Linux uses the same arguments with `python3`. Setup starts the worker. Large seeds synthetic academic records and binds the extra identities. To create or verify the booking, suspension and report scenarios on a fresh large demo, install Playwright Chromium with `npx --prefix frontend playwright install chromium` and run `node frontend/tests/rebuild-scenarios.mjs` after both servers are ready. The current running environment already contains these scenarios.

| Service | Rebuild address |
| --- | --- |
| Frontend and OIDC callback | 127.0.0.1:5174 |
| Go API / private readiness | 127.0.0.1:18180 / 127.0.0.1:19091 |
| Keycloak / Mailpit inbox | 127.0.0.1:8181 / 127.0.0.1:8026 |
| PostgreSQL / Redis | 127.0.0.1:15433 / 127.0.0.1:16380 |

The launcher selects Compose project `tutti-rebuild`, a separate volume set, a distinct real-time namespace and a loopback OIDC issuer. PostgreSQL uses the name `tutti_demo` inside the dedicated database server. Setup preserves records on restart. The worker monitor is inside its network namespace. The Vite proxy serves the authenticated API and WebSocket on the frontend origin.

## Operator checks

`python infra/rebuild_health.py --samples 10` prints timestamped status codes and latency from the private API listener. A missing HTTP response is recorded as null. Readiness covers PostgreSQL, Redis, the subscription and the sampled outbox. Worker, provider and SMTP status require independent probes. The local worker readiness probe can be run with `docker run --rm --network container:tutti-rebuild-mailpit-1 redis:8.2-alpine wget -q -O /dev/null http://127.0.0.1:9092/readyz`.

`python infra/rebuild_health.py --redis-drill` briefly pauses Redis after verifying the exact Compose labels. It samples liveness and readiness, resumes Redis in a finally block and checks completed session IDs. Use the drill during an idle period in this demonstration. Running `node frontend/tests/rebuild-booking.mjs` exercises a mobile booking with separate authenticated roles, releases the slot after acceptance and checks the corresponding Mailpit messages. `node frontend/tests/rebuild-review.mjs` captures the role workspaces privately under the rebuild settings directory. The same review accepts `firefox` or `webkit` to exercise the learner journey with that Playwright browser installed. The provider rate-limits sign-in starts. Allow a minute between independent role suites.

## Return this checkout to its original state

The original local branch was `main` at `614de7805d61af9cd23d474ad6a6e61645e7e796`. The original index and working tree were clean, and the stash list was empty. Git returned “No local changes to save” for the requested stash description `Original local Tutti implementation before frontend rebuild`. There is no original stash commit to apply.

When you want the original source back, save the current rebuild edits separately, verify the newly saved entry and switch to the original branch. Run from the repository root.

```powershell
git status --short --branch
git stash push --include-untracked -m "Frontend rebuild in progress"
git stash list
git switch --no-overwrite-ignore main
git rev-parse HEAD
```

The expected result is the full original SHA above. This switch changes the source seen by both Vite processes. If returning later to the rebuild, switch to `feature/frontend-rebuild`, identify the saved rebuild stash by its description and exact SHA, then use `git stash apply --index <rebuild-stash-SHA>` to restore the saved rebuild work while retaining the stash.

The ignored environment files and five local GitHub Modernize files were preserved privately in `%LOCALAPPDATA%\TuttiDemo\preserved-20261207-202807`. All seven matched the working files by SHA-256 after implementation. Dependencies are generated from each branch's package lock. Original and rebuild Docker volumes have separate Compose project names.
