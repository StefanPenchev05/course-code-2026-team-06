# Frontend rebuild verification

This is the record of the checks made when the rebuilt frontend was merged. Its demo names (for example *Arts and Society* and *Demo Software Engineering*) are those of the demo data at that time; the demo now uses the University of Luxembourg's faculties, see the [local demo guide](../guides/local-demo.md).

## Interface and calendar refinement, 9 December 2026

The current client uses locally hosted Inter throughout. The primary button combines white on `#3D7F62` in light mode and `#17251C` on `#8FC5A8` in dark mode. The calculated contrast ratios are 4.76:1 and 8.13:1 respectively. Form hints follow their controls. All native action buttons use the shared Button component, with dedicated treatments for time slots and calendar entries.

Student discovery retains its faculty and university-wide paths. A new booking starts with Introduction and uses the public policy's permitted duration. The real-backend keyboard journey checks the stored purpose, duration and REQUESTED status. Owner, participant and faculty schedules use the same local-time grid with separate lanes for overlaps. Selecting an event focuses its authorized detail. Clock-change days show chronological entries with zone-labelled time ranges. Public availability contains only the tutor's free intervals.

The frontend baseline had 333 passing tests. The refined suite passed all 336 tests across 48 files. ESLint, TypeScript, the production build and all 34 service-backed Chromium tests passed. The browser suite took 3.4 minutes on the disposable database. Its general accessibility scan had no account-detail fixture. The discipline lifecycle test created a flagged account and scanned the account form. The additions cover overlap geometry, event-to-detail focus, overnight and clock-change intervals, and phone navigation. The booking regressions also check the hint's DOM order and accessible description, selection after returning to the calendar, live availability and the submitted request.

Run the seeded browser review with `node frontend/tests/rebuild-review.mjs polish-verification --layout`. It checks local font use and document width at 360, 390, 768, 1024, 1440 and 1920 CSS pixels in light and dark modes. Private screenshots are under `screens/polish-verification` in the rebuild runtime directory. The Chromium and WebKit seeded reviews passed. On Windows, Firefox completed student interactions, then crashed during axe's populated mobile tutor-results scan. Physical-device and manual screen-reader testing were outside this run.


## Editorial interface review, 8 December 2026

The student workspace uses a horizontal menu and a chronological agenda. Discovery shows approved tutors in aligned rows. At phone widths, the selected academic context stays visible while its controls open in a native dialog. Teaching keeps learning links available alongside requests, availability and activity. Faculty review and administration have a persistent grouped menu on desktop. Instrument Serif and Inter are served from `frontend/public/fonts`, alongside their OFL licenses.

| Check | Result for this revision |
| --- | --- |
| ESLint, application and browser-test TypeScript, Vite production build | All passed. |
| Vitest | 333 passed across 47 files using three workers. The new calendar case covers local midnight in Luxembourg, the Today control, the selected date and a week containing no listed times. |
| Service-backed Chromium suite | 34 passed in 3.9 minutes on the isolated test database. Includes keyboard-only booking, conflict handling, live updates and reconnect, faculty isolation, attendance, suspension and reinstatement. The account detail absent from the general accessibility fixture was scanned after the lifecycle test created a flagged account. |
| Seeded Chromium review | Actual provider sign-in for student, tutor, coordinator and pending accounts. Academic scope, navigation history, calendar export and views, theme persistence, mobile dialog dismissal and keyboard focus return passed. WCAG 2 A/AA and 2.1 A/AA axe scans reported no violations on the pages checked. |
| Seeded WebKit review | Student discovery in scoped and university-wide modes, restored search, day/week calendars, calendar download, theme persistence, mobile filter dialog, focus return and automated accessibility checks passed. |
| Seeded Firefox review on Windows | The student interactions, calendar export, theme persistence and overview scan passed. Axe crashed the page during the populated, mobile results scan. A fresh browser and a software-rendering retry reproduced it. Full Firefox accessibility coverage remains open. |
| Responsive review | Both themes checked at 360, 390, 768, 1024, 1440 and 1920 CSS pixels on 18 signed-in routes. No document-level horizontal overflow was observed. Sign-in and representative role screenshots were inspected before and after the layout changes. |

The local runtime holds screenshots in `screens/editorial-final` and `screens/editorial-refinement`. The latter includes the open mobile filter drawer, scoped results, calendar views and faculty directory. The responsive review used browser emulation. Physical devices and manual screen readers were outside this verification run. Go source, migrations, API contracts and demo records were outside the change set. Earlier load measurements below describe their original runs.


Local Windows host with Docker Desktop, 7 December 2026. The application and nine synthetic provider identities run in the rebuild environment. Browser acceptance and load tests use separate disposable services. The original demonstration has its own identity, database and email capture. Both Vite processes use the current checkout.

## Interface and architecture

The student workspace adds program subjects, a live session planner, shareable tutor filters and an on-demand preview of the next free interval. The profile uses an agenda, rolling week or day calendar in the viewer's time zone. The teaching workspace combines request deadlines, decisions, availability and completion. Tutors can overlay their requested and accepted reservations on published windows. Participants can filter their session history by each persisted status. Coordinator navigation groups review queues and oversight, with a faculty feedback coverage meter derived from the actual aggregate. Participant exports download a private calendar event from an accepted session.

The existing React Router guards, typed feature clients, published policy and authenticated WebSocket invalidations remain the integration contracts. A notification prompts a fresh authorized read. The live client handles reconnects, changes in access and out-of-scope events. Public tutor projections exclude application evidence and private comments. Coordinator routes load on demand. No production Go changes, API changes or migrations were needed.

System, light and dark share semantic surface, text, contrast, status and focus colors. Native inputs, calendars, menu and theme controls support keyboard navigation. The initial HTML loads the preference before React mounts. Only appearance is stored in the theme preference. Navigation changes to a menu on narrow screens. Calendar arithmetic uses civil dates for navigation and absolute instants for bookings. The UI offers supported durations from the live policy.

React 19, TypeScript, Router, Vite, custom CSS, existing input primitives and native Intl remain in use. Lucide React provides the additional line icons under ISC. The application bundle entry is approximately 143 kB compressed. Sponsor acknowledgements use the original public API and text-only footer.

## Academic discovery refinement

The learner selects a faculty, optionally narrows by study level, then selects a program and a canonical subject. Program and subject options come from authenticated catalog reads. Direct search queries the university subject catalog. The tutoring service checks the learner's eligibility in either mode. The coordinator directory takes its faculty from the authenticated account. Registration continues to use the public program catalog.

| Verification | Evidence |
| --- | --- |
| Parent changes, restoration and stale responses | `AcademicFilters.test.tsx` delays program and subject responses, changes parents, tests compatible and incompatible levels, restores invalid links, and injects a foreign faculty into a coordinator link. Duplicate-name fixtures and paginated responses exercise selection by ID. A failed catalog read is retried and distinguished from an empty result. |
| Real catalog and cross-faculty eligibility | `tests/rebuild-review.mjs` signs in to the populated rebuild. Arts and Society → Bachelor → Communication → Demo Software Engineering returned three approved tutors. Direct search returned the same canonical subject and additional tutors. The script compares the scoped UI names to the API, tests an empty program/subject combination, and loads a second page of program subjects. |
| Navigation and booking | `tests/e2e/discovery.spec.ts` checks dependent controls, level changes, profile return and reset. The demo review exercises browser Back and Forward. `booking.spec.ts` books from direct search, and `keyboard.spec.ts` submits from the profile using the keyboard. |
| Layout and accessibility | Before/after review covered 18 signed-in routes across student, tutor and coordinator workspaces, plus sign-in. Both themes were checked at 390, 768, 1024, 1440 and 1920 CSS pixels on the signed-in pages. The populated mobile filters now collapse after selection. The coordinator directory uses labeled table columns on desktop and compact rows on a phone. Focused axe scans cover the populated filters in both themes and the revised directory. |

The WebKit learner review passed, including the populated filter accessibility scans. Firefox completed the learner workflow, keyboard selection, calendar views, export, themes and responsive checks. On this Windows host, Playwright Firefox terminated its page during the additional axe scan of populated mobile discovery. Retrying in a fresh tab reproduced the tooling failure. Chromium and WebKit completed that scan. Manual screen-reader and physical-device testing remain open.

### Files changed in the refinement

- Catalog and search under `frontend/src/features/catalog/`: `AcademicFilters.tsx`, `useAcademicSelection.ts`, `SubjectSearch.tsx` and `api.ts`.
- Learner pages and results: `HomePage.tsx`, `TutorSearchPage.tsx`, `TutorProfilePage.tsx`, `HomeSessions.tsx`, `TutorResults.tsx` and `ApplicationForm.tsx`.
- Teaching, coordination and shared styling: `TutorSessionCard.tsx`, `WindowCalendar.tsx`, `TutorDirectory.tsx`, `CoordinatorTutorPage.tsx`, `AppLayout.tsx` and `styles-marketplace.css` (now `styles-app.css`).
- Tests: `AcademicFilters.test.tsx`, `CoordinatorTutors.test.tsx`, `TutorPages.test.tsx`, `LiveCoordination.test.tsx`, `routes.test.tsx`, `discovery.spec.ts`, `booking.spec.ts`, `rebuild-review.mjs` and `rebuild-booking.mjs`.
- Local operation and verification: `docs/frontend-rebuild/run.md` (now [`docs/guides/local-demo.md`](../guides/local-demo.md)) and this file.

## Functional and use-case traceability

The [requirements matrix](../requirements/requirements-traceability.md) identifies every FR, NFR and original UC, their owning modules and historical decisions. The [route inventory](implementation-inventory.md) maps screens to the actual API and test suites. The following records the rebuild-specific deltas and checks.

| Requirements | Application behavior and evidence |
| --- | --- |
| FR1, FR23 · UC01 | Local Keycloak, trusted bindings, pending and verified access. Real sign-ins for all role types. The suspended fixture received HTTP 403 at callback and 401 on a subsequent session read. Institutional trust remains U02. |
| FR2 · UC02 | Approved tutor discovery. Browser tests choose faculty, optional study level, program and subject, check dependent resets, preview free times and return from a profile. Separate direct search supports shared subjects across faculties. |
| FR3–FR7 · UC03, UC15 | Browser booking, overlap, both-role reservations, mode and deadline enforcement. Mobile SSO request and live tutor acceptance. Checked email capture and participant confirmation. Infrastructure tests cover transactional history/outbox and expiry races. |
| FR8–FR10 · UC04–UC06 | Cancellation with reason releases the slot. Verified one-time feedback, no-show correction and private issue reporting in lifecycle and coordination tests. |
| FR11, FR15 · UC07, UC11 | Faculty reviews the applicant's declaration. Browser tests exercise application submission and private rejection. The synthetic demo data includes approved, rejected and pending examples. [Academic evidence brief](academic-evidence.md) |
| FR12–FR14 · UC08–UC10 | Availability calendars, weekly rules, one-offs, approved bookings, completion and teaching activity. Real-service tests cover protecting a booked interval and changes across open browsers. DST date grouping and calendar export have regression tests. |
| FR16–FR19 · UC12–UC14, UC16 | Faculty monitoring, general issues, separate attendance decisions, semester flags, policy cancellation and account discipline. The lifecycle test confirms persisted history and faculty boundaries. |
| FR20 · UC15 | D16 applies the 24-hour boundary, eligibility at acceptance, cancellation withdrawal and deduplication. Docker integration ran TestSessionReminders. Local Mailpit received request, acceptance and cancellation messages. External delivery remains unverified. |
| FR21–FR22 | TestSponsorReports plus SSO scenario checks for two sponsors and two closed terms. Small-cohort figures were suppressed, the released term returned consistent frozen totals for both sponsors, and CSV inspection checked for identifiers. The plain-text footer names the active sponsors. |
| FR24 · optional | A participant can download an accepted session as an .ics file in My sessions. UTC start/end preserve elapsed time over a clock change. It includes subject, time, generic online location or authorized room. It omits participant IDs, meeting secrets, descriptions and grades. A downloaded event was imported with the independent Python icalendar parser. A downloaded copy is a snapshot. [iCalendar format](https://datatracker.ietf.org/doc/html/rfc5545) |
| FR25–FR27 | Payments, counter-proposals and a notification inbox are outside project scope. |

## Non-functional verification

| Requirements | Observed coverage and limits |
| --- | --- |
| NFR1–NFR4 | Real OIDC access, unauthorized account denial, same-origin writes, participant ownership, faculty isolation and privacy checks. Local HTTP with the demo provider. Production TLS, institutional eligibility and approved retention require institutional evidence. |
| NFR5 | Suppression, immutable snapshots, differing sponsor selection, anonymous export and concurrent publication exercised in the sponsor suite. |
| NFR6–NFR7 | Three-step keyboard booking, mobile booking and live confirmation. Chromium desktop/mobile axe checks and six viewport widths between 360 and 1920 pixels. Coverage includes day/week views and all theme choices. Firefox and WebKit additionally completed real student SSO, discovery, profile day/week views, session export, all three themes, six viewport widths and an automated dark-mode accessibility scan. The full multi-role suite ran on Chromium. Manual assistive-technology validation remains open. |
| NFR8 | 200 authenticated users, 2,000 real HTTP operations in 18.02 s, 110.96 requests/s. All finished within the two-second target in this local run. |
| NFR9 | Local worker transport, retry, lease and reminder tests. Mailpit verifies local SMTP capture. |
| NFR10 | Private recovery drill below. Semester availability needs deployment monitoring. |
| NFR11–NFR12 | Go vet/build/race, PostgreSQL/Redis integration, schema, rollback/reapply and concurrent exclusions. D19 policy consistency is exercised against PostgreSQL. History and outbox write failure tests run in the isolated integration suite. |

| Operation | Count and result | p50 ms | p95 ms | p99 ms | Maximum ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Tutor search | 900 × 200 | 19.10 | 85.45 | 109.43 | 113.37 |
| Availability | 900 × 200 | 15.06 | 83.49 | 105.44 | 108.75 |
| Booking | 100 × 201, 100 expected × 409 | 19.38 | 84.52 | 114.12 | 120.69 |

Linux containers, 32 logical CPUs reported, Go 1.26.11, 10 tutors, 10 rounds. Zero unexpected responses and zero additional database deadlocks. The separate real-time workload held 210 simultaneous sockets for 200 users, delivered 2,100 events and observed zero duplicate browser events or handshake failures. Redis subscription recovery measured 0.53 s. These measurements cover the local test workload.

## Recovery observation

On 7 December 2026 UTC, the API sampled healthy at 19:48:00.421. The guarded drill paused only the rebuild Redis at 19:48:01.133. The first sampled readiness failure was 19:48:07.227, 6.09 s later. Redis resumed at 19:48:07.538. Readiness returned 200 at 19:48:10.594, 3.06 s after resumption. Liveness returned 200 on all ten observations. Seven readiness samples succeeded and three failed, for a 70% sample success ratio during this deliberately interrupted 10.17-second window. The sampling loop waited one second between requests. The private API probes themselves took between 2.3 and 50 ms.

The count and ordered-ID digest of 400 completed sessions were identical before and after the interruption. The scripted probe did not measure user-perceived downtime. Separate browser disconnect tests exercise the paused connection indicator, authoritative refetch and removal of access after suspension. Semester uptime and a production observation period remain open. Assess semester availability with scheduled probes, an agreed observation window, missing-sample accounting and separately recorded dependency incidents.

## Demonstration data

The isolated database contained 3 faculties, 9 programs, 40 subjects, 150 students including 30 approved tutors, and 3 faculty coordinators. There were 36 tutor applications, 20 issues, 80 feedback records, 2 sponsors, and 9 trusted OIDC bindings. After the final mobile booking and cancellation, the database contained 409 sessions, including 400 completed, 2 no-shows and examples of each other persisted state. Counts can change when a participant acts or a worker expires a request. Ten synthetic PDF scenarios and two invalid inputs are reproducible separately from the database.

## Reproduce the checks

- The complete frontend unit/component suite passed 332 tests across 47 files, including 11 additional academic-selection cases. ESLint, TypeScript (application and browser tests) and the production bundle passed.
- All 34 Chromium end-to-end tests passed in 3.7 minutes after the academic filter changes. This included the dependent program filter, live reservation overlay, conflict handling and status-filtered history. The all-page axe scan found no accessibility or phone overflow issues on the pages it checked. Its initial fixture lacked a flagged account. The separate lifecycle test created a flag, opened its account review and passed a focused axe check on that form.
- Dark-theme axe scans passed on the four primary role workspaces. Browser tests caught a label mismatch and a narrow header overflow during the rebuild. The final header uses a visible Account label on desktop and a named icon control on small screens.
- Frontend install, lint, type checking, Vitest and production bundle use `npm --prefix frontend ci` and `npm --prefix frontend run <lint|typecheck|test|build>`. A clean Linux container verified the lockfile installation independently from the live Windows dependency directory.
- `backend/tests/integration/test_docker.ps1` runs the service-backed integration and migration checks. Go race testing ran inside Linux because the native Windows toolchain lacks the configured CGO compiler.
- `backend/tests/integration/test_browser.sh` exercises the real Go API and worker with a disposable `tutti_e2e` database and Redis. See the [browser suite guide](../../frontend/tests/e2e/README.md).
- See the [local guide](../guides/local-demo.md) for role screenshots, SSO scenarios, worker health and the repeatable Redis drill. The private runtime directory holds visual captures, timing logs and historical fixture captures. Current C3 PDFs and expected results are in the [transcript demonstration guide](../guides/transcript-verification.md).
- Production dependency audit returned zero findings. Full dependency audit reported five development-tree findings, three critical, one moderate and one low, involving Vitest, its mocker, tinypool, minimatch and cross-spawn. Toolchain remediation requires independent upgrade verification.
