package application

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
)

type completionFake struct {
	due       []domain.Session
	updated   []domain.Session
	events    []Event
	eventErr  error
	committed bool
	seenNow   time.Time
	seenLimit int
}

func (f *completionFake) TransactCompletions(_ context.Context, work func(CompletionTransaction) error) error {
	updated, events := append([]domain.Session(nil), f.updated...), append([]Event(nil), f.events...)
	if err := work(f); err != nil {
		f.updated, f.events = updated, events // roll back
		return err
	}
	f.committed = true
	return nil
}
func (f *completionFake) DueCompletions(_ context.Context, now time.Time, limit int) ([]domain.Session, error) {
	f.seenNow, f.seenLimit = now, limit
	return f.due, nil
}
func (f *completionFake) UpdateSession(_ context.Context, s domain.Session, previous domain.Status) error {
	if previous != domain.Accepted {
		return domain.ErrBookingState
	}
	f.updated = append(f.updated, s)
	return nil
}
func (f *completionFake) RecordEvent(_ context.Context, e Event) error {
	if f.eventErr != nil {
		return f.eventErr
	}
	f.events = append(f.events, e)
	return nil
}

func TestCompleteEndedSessionsBatch(t *testing.T) {
	now := time.Date(2027, 3, 9, 14, 0, 0, 123456789, time.FixedZone("test", 3600))
	session := func(id string, status domain.Status, end time.Time) domain.Session {
		return domain.Session{ID: id, TutorID: "tutor", StudentID: "student", Status: status, StartsAt: end.Add(-time.Hour), EndsAt: end}
	}
	f := &completionFake{due: []domain.Session{
		session("ended", domain.Accepted, now.Add(-time.Hour)),
		session("ends-now", domain.Accepted, now.UTC().Truncate(time.Microsecond)),
		session("not-ended", domain.Accepted, now.Add(time.Minute)), // the rule decides, not the query
		session("cancelled", domain.Cancelled, now.Add(-time.Hour)),
	}}
	s := NewCompletions(f)
	n, err := s.CompleteEndedSessionsBatch(context.Background(), now, 50)
	if err != nil || n != 2 || len(f.updated) != 2 || !f.committed || f.seenLimit != 50 {
		t.Fatal(n, err, f.updated)
	}
	if f.seenNow.Location() != time.UTC || f.seenNow.Nanosecond()%1000 != 0 {
		t.Fatal("the batch must use UTC at microsecond precision", f.seenNow)
	}
	for i, id := range []string{"ended", "ends-now"} {
		got, event := f.updated[i], f.events[i]
		if got.ID != id || got.Status != domain.Completed || got.CompletedAt == nil || !got.CompletedAt.Equal(f.seenNow) || got.CompletedBy != "" {
			t.Fatalf("%s: %+v", id, got)
		}
		// Actor "" is recorded as SYSTEM; completion notifies nobody.
		if event.SessionID != id || event.Actor != "" || event.From != domain.Accepted || event.To != domain.Completed ||
			!event.At.Equal(f.seenNow) || event.Reason != "" || len(event.Recipients) != 0 {
			t.Fatalf("%s: %+v", id, event)
		}
	}
	for _, limit := range []int{0, MaxCompletionBatchSize + 1} {
		if _, err := s.CompleteEndedSessionsBatch(context.Background(), now, limit); !errors.Is(err, domain.ErrBookingInvalid) {
			t.Fatal(limit, err)
		}
	}
	if _, err := s.CompleteEndedSessionsBatch(context.Background(), time.Time{}, 1); !errors.Is(err, domain.ErrBookingInvalid) {
		t.Fatal(err)
	}

	failure := errors.New("fixture")
	f = &completionFake{due: []domain.Session{session("a", domain.Accepted, now.Add(-time.Hour)), session("b", domain.Accepted, now.Add(-time.Hour))}, eventErr: failure}
	if n, err := NewCompletions(f).CompleteEndedSessionsBatch(context.Background(), now, 50); !errors.Is(err, failure) || n != 0 || len(f.updated) != 0 || f.committed {
		t.Fatal("a failed history write must roll back the whole batch", n, err)
	}
}
