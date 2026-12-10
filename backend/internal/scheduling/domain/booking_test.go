package domain

import (
	"errors"
	"strings"
	"testing"
	"time"
)

func TestExpirationBoundaries(t *testing.T) {
	now := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		notice, delay time.Duration
		valid         bool
	}{
		{2*time.Hour + 59*time.Minute, 0, false},
		{3 * time.Hour, time.Hour, true},
		{24 * time.Hour, time.Hour, true},
		{25 * time.Hour, time.Hour, true},
		{25*time.Hour + time.Second, time.Hour + time.Second, true},
		{48 * time.Hour, 24 * time.Hour, true},
		{72 * time.Hour, 48 * time.Hour, true},
		{96 * time.Hour, 48 * time.Hour, true},
	} {
		got, err := Expiration(now, now.Add(tc.notice))
		if tc.valid && (err != nil || !got.Equal(now.Add(tc.delay))) ||
			!tc.valid && !errors.Is(err, ErrBookingInvalid) {
			t.Errorf("notice %s: %v %v", tc.notice, got, err)
		}
	}
}

func TestBookingValidation(t *testing.T) {
	now := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	r := Request{StartsAt: now, Minutes: 60, Mode: Online, Purpose: "HOMEWORK", Description: "Practice"}
	w := Window{StartsAt: now, EndsAt: now.Add(time.Hour), Mode: Both}
	if r.Validate() != nil || !r.Fits(w) {
		t.Fatal("valid booking rejected")
	}
	for _, change := range []func(*Request){
		func(r *Request) { r.Purpose = Introduction },
		func(r *Request) { r.Minutes = 30 },
		func(r *Request) { r.Purpose = "INVALID" },
		func(r *Request) { r.Mode = Both },
		func(r *Request) { r.Description = " " },
		func(r *Request) { r.StartsAt = now.Add(15 * time.Minute) },
		func(r *Request) { r.StartsAt = now.Add(30*time.Minute + time.Second) },
	} {
		bad := r
		change(&bad)
		if !errors.Is(bad.Validate(), ErrBookingInvalid) {
			t.Fatal(bad)
		}
	}
	r.Purpose, r.Minutes = Introduction, 30
	if err := r.Validate(); err != nil {
		t.Fatal(err)
	}
	// D22: half-hour starts are on the grid, in UTC and in Luxembourg time.
	for _, start := range []time.Time{now.Add(30 * time.Minute), time.Date(2026, 12, 1, 9, 30, 0, 0, time.FixedZone("CET", 3600))} {
		onGrid := r
		onGrid.StartsAt = start
		if err := onGrid.Validate(); err != nil {
			t.Fatal(start, err)
		}
	}
	offGrid := r
	offGrid.StartsAt = now.Add(10 * time.Minute)
	if err := offGrid.Validate(); err == nil || !strings.Contains(err.Error(), "every 30 minutes") {
		t.Fatal(err)
	}
	w.Mode = Onsite
	if r.Fits(w) {
		t.Fatal("wrong slot mode accepted")
	}
	if (Meeting{}).Validate(Online) == nil || (Meeting{Link: "javascript:alert(1)"}).Validate(Online) == nil ||
		(Meeting{Link: "https://example.edu/meet"}).Validate(Online) != nil ||
		(Meeting{Room: "A 204"}).Validate(Onsite) != nil || (Meeting{}).Validate(Onsite) == nil {
		t.Fatal("meeting details do not enforce session mode")
	}
	if _, err := Reason("   "); !errors.Is(err, ErrBookingInvalid) {
		t.Fatal(err)
	}
	if _, err := Reason("Schedule changed"); err != nil {
		t.Fatal(err)
	}
}

func TestBookingTransitionsAndLateCancellation(t *testing.T) {
	now := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	s := Session{Status: Requested, ExpiresAt: now.Add(time.Hour), StartsAt: now.Add(3 * time.Hour)}
	for _, to := range []Status{Accepted, Declined, Cancelled} {
		if err := s.Transition(to, now); err != nil {
			t.Fatal(err)
		}
	}
	if !errors.Is(s.Transition(Accepted, s.ExpiresAt), ErrRequestExpired) ||
		!errors.Is(s.Transition(Declined, s.ExpiresAt), ErrRequestExpired) ||
		s.Transition(Expired, s.ExpiresAt) != nil || s.Transition(Expired, now) == nil {
		t.Fatal("invalid deadline handling")
	}
	s.Status = Accepted
	if s.Transition(Cancelled, now) != nil || s.Transition(Expired, s.ExpiresAt) == nil || s.Transition(Completed, now) != nil {
		t.Fatal("invalid accepted-session transitions")
	}
	for _, status := range []Status{Declined, Expired, Cancelled, Completed, NoShow} {
		s.Status = status
		for _, to := range []Status{Requested, Accepted, Declined, Expired, Cancelled} {
			if s.Transition(to, s.ExpiresAt) == nil {
				t.Fatalf("%s -> %s", status, to)
			}
		}
	}
	if LateCancellation(now, now.Add(24*time.Hour)) || !LateCancellation(now, now.Add(24*time.Hour-time.Second)) {
		t.Fatal("24 hour boundary should be strict")
	}
}

// D14: the professor's scenario. An absent tutor must not be able to cancel
// after the session to avoid a pending no-show report, so cancelling closes at
// the scheduled start for every caller of the shared state machine.
func TestCancellationClosesAtScheduledStart(t *testing.T) {
	start := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	for _, status := range []Status{Requested, Accepted} {
		s := Session{Status: status, RequestedAt: start.Add(-48 * time.Hour), ExpiresAt: start.Add(-24 * time.Hour),
			StartsAt: start, EndsAt: start.Add(time.Hour)}
		for _, at := range []time.Time{start.Add(-time.Hour), start.Add(-time.Microsecond), start} {
			if err := s.Transition(Cancelled, at); err != nil {
				t.Fatalf("%s at %s: %v", status, at, err)
			}
		}
		for _, at := range []time.Time{start.Add(time.Microsecond), s.EndsAt, s.EndsAt.Add(7 * 24 * time.Hour)} {
			err := s.Transition(Cancelled, at)
			if !errors.Is(err, ErrSessionStarted) || !errors.Is(err, ErrBookingState) {
				t.Fatalf("%s at %s: %v", status, at, err)
			}
		}
	}
	if CancellationClosed(start, start) || !CancellationClosed(start.Add(time.Microsecond), start) {
		t.Fatal("the start instant itself must still allow cancelling")
	}
	// Completion and no-show stay possible after the start, so the session can
	// still get its real outcome.
	accepted := Session{Status: Accepted, StartsAt: start, EndsAt: start.Add(time.Hour)}
	if accepted.Transition(Completed, accepted.EndsAt) != nil || accepted.Transition(NoShow, accepted.EndsAt) != nil {
		t.Fatal("outcomes after the session must stay available")
	}
}
