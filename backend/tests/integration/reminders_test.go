package integration_test

import (
	"testing"
	"time"

	workers "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/worker"
	scheduling "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
	schedulingpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/infrastructure/postgres"
)

// TestSessionReminders checks the D16 behaviour table row by row, as the
// Deliverable 3 review asked: late bookings, cancellations, the 24-hour
// boundary, worker downtime and repeated polls. Times are hours after f.start.
func TestSessionReminders(t *testing.T) {
	isolatedRealtimeDatabase(t)
	f := newBookingFixture(t, 3*time.Minute)
	reminders := scheduling.NewReminders(schedulingpg.NewBooking(f.db, schedulingpg.BookingDependencies{}))
	run := func(t *testing.T, at time.Duration, want int) {
		t.Helper()
		n, err := reminders.QueueDueRemindersBatch(f.ctx, f.start.Add(at), scheduling.ReminderBatchSize)
		if err != nil || n != want {
			t.Fatalf("at %s: %d sessions reminded, want %d: %v", at, n, want, err)
		}
	}
	queued := func(t *testing.T, id string, want int) {
		t.Helper()
		f.count(t, want, `SELECT count(*) FROM notifications WHERE session_id=$1 AND type='SESSION_REMINDER'
			AND recipient_user_id IN ($2,$3) AND subject=$4 AND body=$5 AND deduplication_key='session:'||$1||':SESSION_REMINDER'`,
			id, fixture(bookingStudent), fixture(bookingTutor), domain.ReminderSubject, domain.ReminderBody)
	}
	accepted := func(t *testing.T, at time.Duration) string {
		t.Helper()
		id := f.request(t, 201, bookingStudent, at, bookingOffer, bookingSlot)
		f.session(t, 200, "POST", tutorRequestsPath+id+"/accept", testMeeting, bookingTutor)
		return id
	}

	// Everything is booked and accepted at hour 0.
	lateAcceptance := accepted(t, 23*time.Hour)  // accepted 23 h ahead: no reminder
	exactly24 := accepted(t, 24*time.Hour)       // accepted exactly 24 h ahead: reminder due at once
	twoDaysAhead := accepted(t, 48*time.Hour)    // reminder at hour 24
	cancelledEarly := accepted(t, 72*time.Hour)  // cancelled before its reminder time
	cancelledQueued := accepted(t, 96*time.Hour) // cancelled after queueing, before sending
	cancelledSent := accepted(t, 120*time.Hour)  // cancelled after the reminder was sent
	workerDown := accepted(t, 144*time.Hour)     // no worker run between hour 120 and its start
	startedUnsent := accepted(t, 168*time.Hour)  // queued, but not sent before the start

	run(t, 0, 1)
	queued(t, exactly24, 2)
	queued(t, lateAcceptance, 0)

	f.setTime(10 * time.Hour)
	f.session(t, 200, "POST", "/sessions/"+cancelledEarly+"/cancel", testReason, bookingStudent)

	// Hour 24: the two-day session is due; the 24 h one has started unsent, so
	// its reminder is withdrawn rather than delivered after the start.
	run(t, 24*time.Hour, 1)
	queued(t, twoDaysAhead, 2)
	queued(t, exactly24, 0)
	run(t, 24*time.Hour, 0) // a repeated poll never queues a second reminder
	queued(t, twoDaysAhead, 2)

	run(t, 48*time.Hour, 0)
	queued(t, cancelledEarly, 0)

	// The worker's own cycle queues the next one.
	w := workers.Reminders{Service: reminders, BatchSize: scheduling.ReminderBatchSize, MaxBatches: 20,
		Now: func() time.Time { return f.start.Add(72 * time.Hour) }}
	if n, err := w.RunCycle(f.ctx); err != nil || n != 1 {
		t.Fatal("worker cycle", n, err)
	}
	queued(t, cancelledQueued, 2)
	f.setTime(73 * time.Hour)
	f.session(t, 200, "POST", "/sessions/"+cancelledQueued+"/cancel", testReason, bookingStudent)
	queued(t, cancelledQueued, 0) // withdrawn in the cancellation transaction
	f.count(t, 1, "SELECT count(*) FROM notifications WHERE session_id=$1 AND type='SESSION_CANCELLED'", cancelledQueued)

	run(t, 96*time.Hour, 1)
	queued(t, cancelledSent, 2)
	f.exec(t, "UPDATE notifications SET email_status='SENT',email_sent_at=now() WHERE session_id=$1 AND type='SESSION_REMINDER'", cancelledSent)
	f.setTime(97 * time.Hour)
	f.session(t, 200, "POST", "/sessions/"+cancelledSent+"/cancel", testReason, bookingTutor)
	queued(t, cancelledSent, 2) // a sent reminder stays; the cancellation e-mail follows
	f.count(t, 2, "SELECT count(*) FROM notifications WHERE session_id=$1 AND type='SESSION_REMINDER' AND email_status='SENT'", cancelledSent)
	f.count(t, 1, "SELECT count(*) FROM notifications WHERE session_id=$1 AND type='SESSION_CANCELLED'", cancelledSent)

	// Hour 144: the session starting now gets nothing; the next one is due.
	run(t, 144*time.Hour, 1)
	queued(t, workerDown, 0)
	queued(t, startedUnsent, 2)
	run(t, 168*time.Hour, 0)
	queued(t, startedUnsent, 0)

	queued(t, lateAcceptance, 0)
	f.count(t, 2, "SELECT count(*) FROM notifications WHERE type='SESSION_REMINDER'")
	if _, err := reminders.QueueDueRemindersBatch(f.ctx, f.start, 0); err == nil {
		t.Fatal("an empty batch size must be refused")
	}
}
