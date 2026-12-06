package application

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
)

type reminderFake struct {
	due              []domain.Session
	queued           []string
	withdrawn        int
	withdrawErr      error
	queueErr         error
	committed        bool
	seenNow          time.Time
	seenLimit, calls int
}

func (f *reminderFake) TransactReminders(_ context.Context, work func(ReminderTransaction) error) error {
	queued := append([]string(nil), f.queued...)
	if err := work(f); err != nil {
		f.queued = queued // roll back
		return err
	}
	f.committed = true
	return nil
}
func (f *reminderFake) WithdrawStaleReminders(_ context.Context, now time.Time) (int, error) {
	f.calls++
	f.seenNow = now
	return f.withdrawn, f.withdrawErr
}
func (f *reminderFake) DueReminders(_ context.Context, now time.Time, limit int) ([]domain.Session, error) {
	f.seenLimit = limit
	return f.due, nil
}
func (f *reminderFake) QueueReminder(_ context.Context, s domain.Session) error {
	if f.queueErr != nil {
		return f.queueErr
	}
	f.queued = append(f.queued, s.ID)
	return nil
}

func TestQueueDueRemindersBatch(t *testing.T) {
	now := time.Date(2027, 3, 9, 14, 0, 0, 123456789, time.FixedZone("test", 3600))
	accepted := func(id string, start time.Time, acceptedAt time.Time) domain.Session {
		return domain.Session{ID: id, Status: domain.Accepted, StartsAt: start, EndsAt: start.Add(time.Hour), RespondedAt: &acceptedAt}
	}
	in := now.Add(10 * time.Hour)
	f := &reminderFake{due: []domain.Session{
		accepted("due", in, now.Add(-3*24*time.Hour)),
		accepted("late-acceptance", in, now.Add(-time.Hour)), // accepted 11 h before the start
		{ID: "cancelled", Status: domain.Cancelled, StartsAt: in},
	}}
	s := NewReminders(f)
	n, err := s.QueueDueRemindersBatch(context.Background(), now, 50)
	if err != nil || n != 1 || len(f.queued) != 1 || f.queued[0] != "due" || f.seenLimit != 50 || !f.committed {
		t.Fatal(n, err, f.queued)
	}
	if f.calls != 1 || f.seenNow.Location() != time.UTC || f.seenNow.Nanosecond()%1000 != 0 {
		t.Fatal("stale reminders must be withdrawn first, at UTC microsecond precision", f.seenNow)
	}
	for _, limit := range []int{0, MaxReminderBatchSize + 1} {
		if _, err := s.QueueDueRemindersBatch(context.Background(), now, limit); !errors.Is(err, domain.ErrBookingInvalid) {
			t.Fatal(limit, err)
		}
	}
	if _, err := s.QueueDueRemindersBatch(context.Background(), time.Time{}, 1); !errors.Is(err, domain.ErrBookingInvalid) {
		t.Fatal(err)
	}

	failure := errors.New("fixture")
	f = &reminderFake{due: []domain.Session{accepted("a", in, now.Add(-72*time.Hour)), accepted("b", in, now.Add(-72*time.Hour))}, queueErr: failure}
	if n, err := NewReminders(f).QueueDueRemindersBatch(context.Background(), now, 50); !errors.Is(err, failure) || n != 0 || len(f.queued) != 0 {
		t.Fatal("a failed outbox write must roll back the whole batch", n, err)
	}
	f = &reminderFake{withdrawErr: failure}
	if _, err := NewReminders(f).QueueDueRemindersBatch(context.Background(), now, 50); !errors.Is(err, failure) || f.committed {
		t.Fatal("no reminder may be queued when withdrawing stale ones failed", err)
	}
}
