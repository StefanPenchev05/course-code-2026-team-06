package application

import (
	"context"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
)

const (
	ReminderBatchSize    = 50
	MaxReminderBatchSize = 500
)

// ReminderTransaction is the locked unit of work of one reminder batch.
type ReminderTransaction interface {
	// DueReminders locks accepted sessions whose reminder is due at now and that
	// have no reminder yet. Rows that another worker holds are skipped.
	DueReminders(ctx context.Context, now time.Time, limit int) ([]domain.Session, error)
	// QueueReminder queues one reminder e-mail per participant in the outbox,
	// at most once per participant and session.
	QueueReminder(ctx context.Context, session domain.Session) error
}

type ReminderRepository interface {
	TransactReminders(context.Context, func(ReminderTransaction) error) error
	// WithdrawStaleReminders deletes reminders that are still unsent and
	// unclaimed although their session is no longer accepted or has started.
	WithdrawStaleReminders(ctx context.Context, now time.Time) (int, error)
}

// ReminderService queues the 24-hour session reminders of FR20 (D16).
type ReminderService struct{ repo ReminderRepository }

func NewReminders(repo ReminderRepository) *ReminderService { return &ReminderService{repo: repo} }

// QueueDueRemindersBatch first withdraws stale reminders, then queues the
// reminders of at most limit due sessions in one transaction. It returns the
// number of sessions reminded. Cancelling or finishing a session withdraws an
// unsent reminder in the same transaction (see RecordEvent), so this sweep only
// catches reminders whose session started while e-mail delivery was down.
func (s *ReminderService) QueueDueRemindersBatch(ctx context.Context, now time.Time, limit int) (int, error) {
	if now.IsZero() || limit < 1 || limit > MaxReminderBatchSize {
		return 0, domain.ErrBookingInvalid
	}
	now = now.UTC().Truncate(time.Microsecond)
	if _, err := s.repo.WithdrawStaleReminders(ctx, now); err != nil {
		return 0, err
	}
	count := 0
	err := s.repo.TransactReminders(ctx, func(tx ReminderTransaction) error {
		sessions, err := tx.DueReminders(ctx, now, limit)
		if err != nil {
			return err
		}
		for _, session := range sessions {
			// The query and the domain rule must agree; the rule decides.
			if !session.ReminderDue(now) {
				continue
			}
			if err := tx.QueueReminder(ctx, session); err != nil {
				return err
			}
			count++
		}
		return nil
	})
	if err != nil {
		return 0, err
	}
	return count, nil
}
