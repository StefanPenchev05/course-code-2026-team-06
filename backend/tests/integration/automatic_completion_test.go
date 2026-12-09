package integration_test

import (
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	workers "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/worker"
	scheduling "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/application"
	schedulingpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/infrastructure/postgres"
)

// TestAutomaticCompletion checks D21 against PostgreSQL: an accepted session
// completes on its own once it has ended, a pending no-show report or an open
// problem report holds it until the coordinator decides, and a no-show
// confirmed later still corrects the completion (D06). Times are hours after
// f.start; every session lasts one hour.
func TestAutomaticCompletion(t *testing.T) {
	isolatedRealtimeDatabase(t)
	f := newBookingFixture(t, 3*time.Minute)
	completions := scheduling.NewCompletions(schedulingpg.NewBooking(f.db, schedulingpg.BookingDependencies{}))
	run := func(t *testing.T, at time.Duration, want int) {
		t.Helper()
		n, err := completions.CompleteEndedSessionsBatch(f.ctx, f.start.Add(at), scheduling.CompletionBatchSize)
		if err != nil || n != want {
			t.Fatalf("at %s: %d sessions completed, want %d: %v", at, n, want, err)
		}
	}
	status := func(t *testing.T, id, want string) {
		t.Helper()
		f.count(t, 1, "SELECT count(*) FROM tutoring_sessions WHERE id=$1 AND status=$2", id, want)
	}
	completedBySystem := func(t *testing.T, id string, at time.Duration) {
		t.Helper()
		f.count(t, 1, `SELECT count(*) FROM tutoring_sessions WHERE id=$1 AND status='COMPLETED'
			AND completed_at=$2 AND completed_by_tutor_id IS NULL`, id, f.start.Add(at))
		f.count(t, 1, `SELECT count(*) FROM session_status_history WHERE session_id=$1 AND from_status='ACCEPTED'
			AND to_status='COMPLETED' AND actor_kind='SYSTEM' AND changed_by_user_id IS NULL AND changed_at=$2`, id, f.start.Add(at))
		f.count(t, 0, "SELECT count(*) FROM session_participant_blocks WHERE session_id=$1", id)
	}
	accepted := func(t *testing.T, at time.Duration) string {
		t.Helper()
		id := f.request(t, 201, bookingStudent, at, bookingOffer, bookingSlot)
		f.session(t, 200, "POST", tutorRequestsPath+id+"/accept", testMeeting, bookingTutor)
		return id
	}
	evidence := map[string]string{"description": "The tutor did not join the meeting."}
	note := map[string]string{"resolution_note": "Reviewed both accounts of the meeting."}
	report := func(t *testing.T, id string) string {
		t.Helper()
		f.session(t, 201, "POST", "/sessions/"+id+"/no-show-reports", evidence, bookingStudent)
		var reportID string
		if err := f.db.QueryRow(f.ctx, "SELECT id::text FROM attendance_reports WHERE session_id=$1 AND status='PENDING'", id).Scan(&reportID); err != nil {
			t.Fatal(err)
		}
		return reportID
	}

	// Everything is booked and accepted at hour 0.
	plain := accepted(t, 10*time.Hour)    // ends at hour 11
	reported := accepted(t, 20*time.Hour) // a no-show report before the worker runs
	problem := accepted(t, 30*time.Hour)  // a problem report filed before the end
	later := accepted(t, 50*time.Hour)    // completed by the worker's own cycle
	f.count(t, 2, "SELECT count(*) FROM session_participant_blocks WHERE session_id=$1", plain)

	run(t, 11*time.Hour-time.Microsecond, 0) // not ended yet
	run(t, 11*time.Hour, 1)                  // the end instant counts
	completedBySystem(t, plain, 11*time.Hour)
	run(t, 11*time.Hour, 0) // a repeated poll changes nothing
	f.count(t, 0, "SELECT count(*) FROM notifications WHERE session_id=$1 AND type NOT IN ('NEW_REQUEST','REQUEST_ACCEPTED')", plain)

	// A pending no-show report holds the session; rejecting it releases it.
	f.setTime(21*time.Hour + 30*time.Minute)
	pending := report(t, reported)
	f.exec(t, `INSERT INTO issue_reports (reporter_user_id,faculty_id,session_id,description)
		SELECT student_id,faculty_id,id,'The meeting link did not work.' FROM tutoring_sessions WHERE id=$1`, problem)
	run(t, 31*time.Hour, 0)
	status(t, reported, "ACCEPTED")
	status(t, problem, "ACCEPTED")
	f.session(t, 200, "POST", "/coordinator/attendance-reports/"+pending+"/reject", note, bookingCoordinator)
	run(t, 32*time.Hour, 1)
	completedBySystem(t, reported, 32*time.Hour)

	// An open problem report holds the session until it is resolved.
	status(t, problem, "ACCEPTED")
	f.exec(t, `UPDATE issue_reports SET status='RESOLVED',resolved_at=now(),handled_by_coordinator_id=$2,
		resolution_note='Sent a new meeting link.' WHERE session_id=$1`, problem, fixture(bookingCoordinator))
	run(t, 33*time.Hour, 1)
	completedBySystem(t, problem, 33*time.Hour)

	// The worker's own cycle completes the next one.
	w := workers.Completions{Service: completions, BatchSize: scheduling.CompletionBatchSize, MaxBatches: 20,
		Now: func() time.Time { return f.start.Add(51 * time.Hour) }}
	if n, err := w.RunCycle(f.ctx); err != nil || n != 1 {
		t.Fatal("worker cycle", n, err)
	}
	completedBySystem(t, later, 51*time.Hour)

	// D06 still applies: a no-show confirmed after the automatic completion corrects it.
	f.setTime(52 * time.Hour)
	f.session(t, 200, "POST", "/coordinator/attendance-reports/"+report(t, plain)+"/confirm", note, bookingCoordinator)
	status(t, plain, "NO_SHOW")
	f.count(t, 1, "SELECT count(*) FROM user_violations WHERE session_id=$1 AND kind='NO_SHOW'", plain)

	// Only the session's own tutor may be recorded as completing tutor.
	_, err := f.db.Exec(f.ctx, "UPDATE tutoring_sessions SET completed_by_tutor_id=$2 WHERE id=$1", later, fixture(bookingOtherTutor))
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23514" {
		t.Fatal("a completing tutor other than the session's tutor must be refused", err)
	}
	if _, err := completions.CompleteEndedSessionsBatch(f.ctx, f.start, 0); err == nil {
		t.Fatal("an empty batch size must be refused")
	}
}
