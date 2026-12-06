package domain

import (
	"testing"
	"time"
)

// D16, answering the professor's Deliverable 3 review point on reminders: the
// behaviour table for late bookings, cancellations and the 24-hour boundary.
func TestReminderBehaviour(t *testing.T) {
	start := time.Date(2027, 3, 10, 14, 0, 0, 0, time.UTC)
	at := func(d time.Duration) *time.Time { v := start.Add(d); return &v }
	for _, tc := range []struct {
		name     string
		status   Status
		accepted *time.Time
		gets     bool
	}{
		{"accepted two days ahead", Accepted, at(-48 * time.Hour), true},
		{"accepted exactly 24 h ahead", Accepted, at(-24 * time.Hour), true},
		{"late acceptance, just under 24 h ahead", Accepted, at(-24*time.Hour + time.Microsecond), false},
		{"late acceptance, 3 h ahead", Accepted, at(-3 * time.Hour), false},
		{"still waiting for the tutor", Requested, nil, false},
		{"cancelled", Cancelled, at(-48 * time.Hour), false},
		{"declined", Declined, nil, false},
		{"expired", Expired, nil, false},
		{"completed", Completed, at(-48 * time.Hour), false},
		{"no-show", NoShow, at(-48 * time.Hour), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := Session{Status: tc.status, StartsAt: start, EndsAt: start.Add(time.Hour), RespondedAt: tc.accepted}
			if s.GetsReminder() != tc.gets {
				t.Fatalf("GetsReminder() = %v, want %v", !tc.gets, tc.gets)
			}
			for _, now := range []time.Time{start.Add(-24 * time.Hour), start.Add(-time.Microsecond)} {
				if s.ReminderDue(now) != tc.gets {
					t.Fatalf("ReminderDue(%s) = %v, want %v", now, !tc.gets, tc.gets)
				}
			}
			for _, now := range []time.Time{start.Add(-24*time.Hour - time.Microsecond), start, s.EndsAt} {
				if s.ReminderDue(now) {
					t.Fatalf("reminder due at %s, outside [start-24h, start)", now)
				}
			}
		})
	}
	s := Session{StartsAt: start}
	if !s.ReminderTime().Equal(start.Add(-24 * time.Hour)) {
		t.Fatal(s.ReminderTime())
	}
	if s.ReminderTime().Sub(start) != -ReminderLead() || LateCancellation(start.Add(-ReminderLead()), start) {
		t.Fatal("the reminder and late-cancellation windows must share the 24 h boundary")
	}
}
