package integration_test

import (
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

// testCancellationWindow covers D14, the professor's Deliverable 2 scenario:
// an absent tutor must not escape a pending no-show report by cancelling the
// session afterwards. Cancelling closes at the scheduled start for participants
// and coordinators, in Go and in PostgreSQL.
func (f *policyFixture) testCancellationWindow(t *testing.T) {
	// The authority subtest logged this coordinator out; sign in again.
	f.cookie[policyCoordinator] = f.a.call(t, 200, "POST", "/auth/login", map[string]string{
		"email": fixture(policyCoordinator) + "@uni.example", "password": password}, nil).Result().Cookies()[0]
	// f.book advances f.next by two hours, so the latest booking starts here.
	startOf := func() time.Time { return f.start.Add(time.Duration(f.next-2) * time.Hour) }
	started := func(t *testing.T, w *httptest.ResponseRecorder) {
		t.Helper()
		if !strings.Contains(w.Body.String(), "already started") {
			t.Fatal(w.Body.String())
		}
	}

	t.Run("start instant is the last moment to cancel", func(t *testing.T) {
		atStart := f.book(t, true)
		f.clock.Store(startOf().UnixMicro())
		f.a.call(t, 200, "POST", policyPath(atStart), policyReason, f.cookie[policyCoordinator])
		f.cancelled(t, atStart, policyCoordinator, policyReason["reason"], "ACCEPTED")

		afterStart := f.book(t, true)
		f.clock.Store(startOf().Add(time.Microsecond).UnixMicro())
		before := f.state(t, afterStart)
		started(t, f.a.call(t, 409, "POST", "/sessions/"+afterStart+"/cancel", testReason, f.cookie[policyStudent]))
		started(t, f.a.call(t, 409, "POST", "/sessions/"+afterStart+"/cancel", testReason, f.cookie[policyTutor]))
		started(t, f.a.call(t, 409, "POST", policyPath(afterStart), policyReason, f.cookie[policyCoordinator]))
		if f.state(t, afterStart) != before {
			t.Fatal("a refused cancellation changed the session, history or outbox")
		}
	})

	t.Run("pending no-show report cannot be escaped by cancelling", func(t *testing.T) {
		id := f.book(t, true)
		// The tutor does not come. Reporting opens at the scheduled end.
		f.clock.Store(startOf().Add(time.Hour).UnixMicro())
		report := f.session(t, 201, "POST", "/sessions/"+id+"/no-show-reports",
			map[string]string{"description": "The tutor did not come."}, policyStudent)["id"].(string)
		started(t, f.a.call(t, 409, "POST", "/sessions/"+id+"/cancel", testReason, f.cookie[policyTutor]))
		started(t, f.a.call(t, 409, "POST", policyPath(id), policyReason, f.cookie[policyCoordinator]))
		f.count(t, 1, "SELECT count(*) FROM tutoring_sessions WHERE id=$1 AND status='ACCEPTED'", id)
		f.session(t, 200, "POST", "/coordinator/attendance-reports/"+report+"/confirm",
			map[string]string{"resolution_note": "The tutor was absent."}, policyCoordinator)
		f.count(t, 1, "SELECT count(*) FROM tutoring_sessions WHERE id=$1 AND status='NO_SHOW'", id)
		f.count(t, 1, "SELECT count(*) FROM user_violations WHERE session_id=$1 AND user_id=$2 AND kind='NO_SHOW'", id, fixture(policyTutor))
		f.count(t, 0, "SELECT count(*) FROM session_status_history WHERE session_id=$1 AND to_status='CANCELLED'", id)
	})

	t.Run("database rejects a direct cancellation after the start", func(t *testing.T) {
		id := f.book(t, true)
		tx, err := f.db.Begin(f.ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(f.ctx)
		_, err = tx.Exec(f.ctx, `UPDATE tutoring_sessions SET status='CANCELLED',cancelled_at=$2,
			cancelled_by_user_id=student_id,cancellation_reason='Direct write' WHERE id=$1`, id, startOf().Add(time.Minute))
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "23514" || !strings.Contains(pgErr.Message, "scheduled start") {
			t.Fatal(err)
		}
	})
}
