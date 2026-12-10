# Business-rule policy (decision D19)

Tutti's business rules use a small set of numbers: how much notice a booking needs, how long a session can last, when a cancellation is late, how long a no-show can be reported, and so on. Decision D19 keeps every one of these numbers in **one place**, `backend/internal/platform/policy`. The Go rules read them from there, the browser asks the server for them, and PostgreSQL checks them again. Tests and a startup check fail if the database disagrees.

The numbers come from the requirements and the decisions. They are not settings: there is no environment variable and no admin page for them. Changing one is a code change with a migration (see [Changing a number](#changing-a-number)).

## The numbers

| Number | Value | Rule | Where PostgreSQL has it |
| --- | --- | --- | --- |
| Minimum notice | 3 hours | FR6: a session must be requested at least this long before its start. | `tutoring_sessions` notice check (migration 5) |
| Urgent notice limit | 25 hours | FR6: up to this notice, the urgent answer deadline applies. | `tutoring_sessions` expiry check |
| Urgent answer time and start buffer | 1 hour, 2 hours | FR6: answer within 1 hour and at least 2 hours before the start, whichever comes first. | `tutoring_sessions` expiry check |
| Standard answer time and start buffer | 48 hours, 24 hours | FR6: otherwise within 48 hours and at least 24 hours before the start. | `tutoring_sessions` expiry check |
| Late cancellation | 24 hours | FR8: cancelling closer to the start is late; exactly 24 hours is not. | `session_policies` row |
| Session lengths | Introduction 30 minutes; other purposes 60, 90, 120 minutes | FR4. | `tutoring_sessions` purpose and duration checks |
| Start grid | 30 minutes | FR3, D22: sessions start on the hour or the half hour, with no seconds (counted in UTC, the same in Luxembourg time). | Not checked by PostgreSQL; Go refuses other starts with 422 |
| No-show report window | 168 hours (7 days) | FR18: reports are open from the scheduled end until this long after it. | `attendance_reports` trigger (migration 6) |
| Flag threshold | 2 violations | FR18, D06: confirmed violations in one semester that flag an account. | `session_policies` row; `user_semester_flags` keeps two violation columns |
| Grade range | 15 to 20 | FR11: grades out of 20, at most two decimals. | `tutor_qualifications` grade check (migration 3) |
| Rating scale | 1 to 5 | FR9: whole numbers. | `feedback` rating check (migration 6) |
| Reminder lead | 24 hours | FR20, D16: a reminder is due this long before the start. | Passed to the worker's SQL as a parameter |
| Sponsor minimum group | 5 | FR21, D17: figures need at least 5 people, and the average at least 5 ratings. | `sponsor_reports` minimum-group check (migration 22) |
| Sponsor report delay | 7 days | FR21, D17: a semester can be reported this long after its end. | Passed to the SQL as a parameter |

Text length limits (descriptions, reasons, comments, notes) are input limits, not business rules, and stay where they are.

## Backend

`policy.Current()` returns a copy of the policy. The domain rules use it:

- **Scheduling**: `Purpose.Allows`, `Request.Validate` (start grid, `Booking.OnStartGrid`), `Expiration`, `LateCancellation`, `ReminderLead()` and the reminder e-mail text.
- **Coordination**: `AbsentParticipant` (no-show window), `SponsorMinimumGroup()`, `SponsorReportDelay()` and the report notes.
- **Tutoring**: `ParseGrade` and `Grade.Valid`.
- **Feedback**: `Input.Normalize` and its error message.

Error messages name the number from the policy, for example `booking requires at least 3 hours of notice`.

`Policy.Validate()` checks that the numbers fit together: whole hours, whole days for the sponsor delay, a start grid that divides an hour, lengths in steps of the start grid, ordered ranges, and booking times that always leave time to answer before the start.

### Startup check

The API and the worker call `Validate()` and then `CheckPolicy` (Scheduling's PostgreSQL adapter) before they start. `CheckPolicy` compares the `session_policies` columns with the policy: the stored rows and the row PostgreSQL would create by default. It tries that default row in a transaction that is always rolled back, so nothing is kept. On a difference the process stops with a message that names the first column that differs, for example `session_policies.min_booking_notice_hours is 3 in a stored row but 4 in the application policy; apply the matching migration` (or `in the column defaults` when the table has no rows yet). The unit test `TestCheckPolicy` covers both cases without a database.

### Agreement test

The integration test `TestPolicyMatchesDatabase` (`backend/tests/integration/policy_test.go`) proves that Go and PostgreSQL accept and reject the same values. It derives every expectation from the Go rules and tries the matching row in PostgreSQL, each in a savepoint that is rolled back:

- notice just under the minimum, and the answer deadline for notices on both sides of the urgent limit, exact and off by one microsecond;
- every purpose with lengths from 15 to 150 minutes;
- grades just inside and just outside the range;
- every rating from one below the scale to one above;
- no-show reports at the edges of the window;
- sponsor reports with the minimum group and one person fewer.

It also runs `CheckPolicy` and checks that a changed policy is reported. A number changed in Go without a migration therefore fails this test.

## Public API

`GET /api/v1/public/policy` publishes the numbers ([OpenAPI](../openapi/policy.yaml)). No session is needed, because the rules are the same for everyone. Query parameters are rejected with `400`.

```json
{"data":{"booking":{"min_notice_hours":3,"urgent_notice_max_hours":25,"urgent_answer_hours":1,
"urgent_start_buffer_hours":2,"standard_answer_hours":48,"standard_start_buffer_hours":24,
"late_cancellation_hours":24,"introduction_minutes":[30],"session_minutes":[60,90,120],"start_step_minutes":30},
"attendance":{"no_show_report_hours":168,"flag_violations":2},"tutoring":{"min_grade":15,"max_grade":20},
"feedback":{"min_rating":1,"max_rating":5},"reminders":{"lead_hours":24},
"sponsor_reports":{"minimum_group":5,"delay_days":7}}}
```

## Frontend

`frontend/src/shared/policy` loads the policy once per page load and shares it between all pages. A failed or incomplete answer is not kept, so the next page asks again.

- `usePolicy()` returns the policy, or `null` while it loads or after a failure.
- `<PolicyGate>` shows its content only with the policy loaded, and otherwise a loading message or an error with **Try again**. Forms that offer choices use it: booking, cancelling, rating and applying to tutor.
- Pages that only explain a rule use `usePolicy()` and fall back to words without the number while it loads.

No feature copies a number. Booking lengths, start times, the late-cancellation warning, the no-show button, the rating choices, the grade check and the explanatory texts all use the policy. The server checks every request again.

Component tests start with the policy loaded (`src/test/setup.ts` fills the cache with `src/test/policy.ts`), and `mockApi` answers `GET /api/v1/public/policy` unless a test routes it itself.

## Changing a number

1. Change the value in `backend/internal/platform/policy/policy.go` and run its unit tests.
2. Add a new, reversible migration for every database check that names the number (see the table), including the `session_policies` column default and check where there is one. A different flag threshold also needs a new shape for `user_semester_flags`, which stores the violations that created a flag.
3. Run `TestPolicyMatchesDatabase`; it fails until the migration matches.
4. Update the requirement or decision that states the number, and this page.

The frontend needs no change: it reads the new number from the server.
