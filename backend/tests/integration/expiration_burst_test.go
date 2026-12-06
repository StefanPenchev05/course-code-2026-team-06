package integration_test

import (
	"testing"
	"time"

	workers "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/worker"
)

// TestExpirationBurstWithinOneCycle covers D15, the professor's Deliverable 2
// question: 200 requests that become due at the same moment. Before, the worker
// expired 50 per 10 s iteration, so the last ones waited about 30 s more. One
// cycle must now expire all 200 within its budget, which keeps every request
// within 15 s of its deadline with the default 10 s interval.
func TestExpirationBurstWithinOneCycle(t *testing.T) {
	isolatedRealtimeDatabase(t)
	f := newBookingFixture(t, 3*time.Minute)
	// Requests made now for sessions at least 72 h ahead all expire at now + 48 h.
	// Two student/tutor pairs each request 100 adjacent hours in their own slot.
	for i := range 100 {
		at := time.Duration(72+i) * time.Hour
		f.request(t, 201, bookingStudent, at, bookingOffer, bookingSlot)
		f.request(t, 201, bookingOtherStudent, at, bookingOtherOffer, bookingOtherSlot)
	}
	f.count(t, 200, "SELECT count(*) FROM tutoring_sessions WHERE status='REQUESTED' AND expires_at=$1", f.start.Add(48*time.Hour))

	f.setTime(48 * time.Hour)
	w := workers.Expiration{Service: f.service, BatchSize: 50, MaxBatches: 20, Now: func() time.Time { return time.UnixMicro(f.clock.Load()) }}
	began := time.Now()
	n, err := w.RunCycle(f.ctx)
	elapsed := time.Since(began)
	if err != nil || n != 200 {
		t.Fatalf("one cycle expired %d of 200 due requests: %v", n, err)
	}
	if elapsed >= workers.ExpirationCycleBudget {
		t.Fatalf("one cycle took %s; the 15 s target allows at most %s", elapsed, workers.ExpirationCycleBudget)
	}
	t.Logf("expired 200 simultaneous requests in one cycle in %s", elapsed.Round(time.Millisecond))
	f.count(t, 0, "SELECT count(*) FROM tutoring_sessions WHERE status='REQUESTED'")
	f.count(t, 200, "SELECT count(*) FROM session_status_history WHERE to_status='EXPIRED' AND actor_kind='SYSTEM'")
	f.count(t, 400, "SELECT count(*) FROM notifications WHERE type='REQUEST_EXPIRED'")
	f.count(t, 0, "SELECT count(*) FROM session_participant_blocks")
	if n, err := w.RunCycle(f.ctx); err != nil || n != 0 {
		t.Fatal("nothing may be left for the next cycle", n, err)
	}
}
