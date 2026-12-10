# Rebuild inventory at 614de78

The existing React route guards, feature API clients, policy provider, and authenticated WebSocket client are the integration boundary. Each feature's `api.ts` defines its request, response and pagination types. The business modules recheck permissions and ownership on every write. The browser uses server responses for success states.

| Routes | Authority and requirements | Owning API under /api/v1 | Existing verification |
|---|---|---|---|
| /login, /register, / | Identity, pending/approved/suspended, FR1/23, UC01 | auth/me, auth/oidc, public registration catalog | LoginPage, RegisterPage, session, sso, live-access |
| /tutors, /tutors/:id | Verified student, shared program subject, FR2–6, UC02–03 | subjects, programs/:id/subjects, tutors, tutors/:id/availability, sessions | TutorPages, discovery, booking, live-booking |
| /sessions | Participant, FR3–10, UC04–06 | sessions/me, sessions/:id, cancel, feedback, attendance | BookingPages, session-lifecycle, live-sessions |
| /report | Verified student, FR10, UC06 | issues | issue domain and integration tests |
| /tutor-applications | Verified student, FR11, UC07 | tutor-applications | application service and lifecycle tests |
| /tutor, /tutor/availability, /tutor/activity | Tutor, FR12–14, UC08–10 | tutors/me/session-requests, sessions, availability and activity | TeachingPage, TutorAvailabilityPage, tutor-sessions, live-availability |
| /coordinator/verifications and detail | Home faculty, enrollment decision | coordinator/verifications | account, live-coordination |
| /coordinator/tutor-applications and detail | Faculty coordinator, FR15, UC11 | coordinator/tutor-applications | coordinator decision tests |
| /coordinator, /coordinator/tutors and detail | Tutor faculty, FR16/19, UC12 | coordinator/statistics and coordinator/tutors | monitoring and policy cancellation integration |
| /coordinator/issues, /coordinator/no-show-reports and detail | Assigned faculty, FR17, UC13 | coordinator/issues, coordinator/no-show-reports | attendance, issues and live-coordination |
| /coordinator/flags, /coordinator/users/:id | Home faculty, FR18/19, UC14/16 | coordinator flag, user, suspension and reinstatement APIs | suspension integration, live-access |
| /coordinator/sponsor-reports and public footer | Coordinator snapshots and public acknowledgement, FR21/22 | coordinator/sponsor-reports, public/sponsors | sponsor domain, component and integration tests |
| Worker | System, FR6/7/14/20, UC15 | Transactional expiry, notifications, reminders and automatic completion of ended sessions (D21) | worker, notification delivery and reminder integration |

The baseline passed 316 frontend tests. The baseline screenshot set covers all four account types. The original interface exposed most workflows through lists, with limited visual hierarchy and no theme control. Preserve the existing loading, error, empty, retry and live-refresh paths.

See [requirements traceability](../requirements/requirements-traceability.md) and [decisions D01–D22](../requirements/requirements-decisions.md). D22 resolved U01 (start-time alignment); U02 remains open on institutional SSO, U03 on academic evidence and U04 on retention. FR24 is optional and FR25–27 are excluded.


## Contracts, invalidation and failure states

The following source links contain the route strings and typed request/response definitions used by the screens. List operations preserve cursor-independent limit/offset pagination. Authentication failures go through the shared client, which rechecks access after forbidden responses.

| Read or decision | Typed API and data | Refresh and recovery |
| --- | --- | --- |
| Sign-in, registration, pending or rejected registration | [Identity client](../../frontend/src/features/auth/api.ts), [account DTOs](../../frontend/src/features/auth/types.ts), [OIDC contract](../openapi/identity-oidc.yaml) | Role and faculty changes replace the authorized workspace. Rejected applicants can correct and resubmit. Failed provider callbacks use the existing server denial response. |
| Subject, degree, faculty, program, tutor results and profile | [Catalog](../../frontend/src/features/catalog/api.ts), [tutor projections](../../frontend/src/features/tutors/types.ts), [tutor API](../../frontend/src/features/tutors/api.ts) | Matching availability/activity events refetch visible tutors. Search handles no offering and a failed search separately. Preview reads the first published interval on demand. |
| Session planner, participant history and tutor decisions | [Booking request and session](../../frontend/src/features/bookings/types.ts), [session client](../../frontend/src/features/bookings/api.ts) | Booking events update both participants. Failed mutations retain input where supported, conflict prompts availability refresh, cancellation and acceptance render the returned state. History can filter each persisted status. |
| Tutor publication and reservations | [Availability operations](../../frontend/src/features/availability/api.ts), [window/rule/exception data](../../frontend/src/features/availability/types.ts) | Availability events refetch published windows. The optional reservation view reads the tutor's requested and accepted queues. Booking events refresh it. The API rejects removal of protected windows. |
| Application submission and decisions | [Application client](../../frontend/src/features/tutorApplications/api.ts), [DTOs](../../frontend/src/features/tutorApplications/types.ts) | Tutor application events invalidate owner and faculty queues. Decision conflicts refresh the status. The reviewer sees the private declaration. |
| Verification | [Verification client](../../frontend/src/features/verifications/api.ts), [DTOs](../../frontend/src/features/verifications/types.ts) | Coordination events refetch the authorized queue. Reasons remain private to the applicable workflow. |
| Ratings, activity, tutor directory, faculty totals and policy cancellation | [Participant feedback](../../frontend/src/features/feedback/api.ts), [faculty monitoring](../../frontend/src/features/coordinatorMonitoring/api.ts), [monitoring DTOs](../../frontend/src/features/coordinatorMonitoring/types.ts) | Activity and booking events refresh derived completed-session measures. A correction can exclude a rating from current totals. Empty or unrated is a separate state. |
| General issues, attendance, flags, sanctions and history | [Report](../../frontend/src/features/issueReports/api.ts), [inbox](../../frontend/src/features/issueInbox/api.ts), [attendance](../../frontend/src/features/noShowReports/api.ts), [discipline](../../frontend/src/features/accountDiscipline/api.ts) | Coordination and account-access events invalidate only authorized views. Review decisions remain server-side. Foreign or unavailable evidence yields an empty or denied result according to its endpoint. |
| Reports and footer | [Sponsor client](../../frontend/src/features/sponsorReports/api.ts), [snapshot DTOs](../../frontend/src/features/sponsorReports/types.ts), [report contract](../openapi/sponsor-reports.yaml) | Report creation returns the immutable record. The footer reads active sponsor names. Suppressed figures remain hidden in downloaded CSV. |

The browser has no privileged directory for resolving participant IDs to private names. The tutor directory returns subject offerings and aggregate ratings. Live availability supplies time and mode details when requested. The operator monitor is private to the host. See [rebuild verification](verification.md) for updated FR24 and measured results.
