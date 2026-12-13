package domain

import (
	"testing"
	"time"
)

// D21: only an accepted session completes on its own, from its scheduled end on,
// and the worker's rule agrees with the tutor's own completion (Transition).
func TestCompletionDue(t *testing.T) {
	start := time.Date(2027, 3, 10, 14, 0, 0, 0, time.UTC)
	end := start.Add(time.Hour)
	for _, tc := range []struct {
		status Status
		due    bool
	}{
		{Accepted, true}, {Requested, false}, {Declined, false}, {Expired, false},
		{Cancelled, false}, {Completed, false}, {NoShow, false},
	} {
		s := Session{Status: tc.status, StartsAt: start, EndsAt: end}
		for _, now := range []time.Time{end, end.Add(time.Microsecond), end.Add(30 * 24 * time.Hour)} {
			if s.CompletionDue(now) != tc.due {
				t.Fatalf("%s at %s: CompletionDue = %v, want %v", tc.status, now, !tc.due, tc.due)
			}
			if tc.due && s.Transition(Completed, now) != nil {
				t.Fatalf("%s at %s: due but the transition is refused", tc.status, now)
			}
		}
		for _, now := range []time.Time{start, end.Add(-time.Microsecond)} {
			if s.CompletionDue(now) {
				t.Fatalf("%s due before its end, at %s", tc.status, now)
			}
		}
	}
}
