package application

import (
	"context"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
)

const (
	CompletionBatchSize    = 50
	MaxCompletionBatchSize = 500
)

// CompletionTransaction is the locked unit of work of one completion batch.
type CompletionTransaction interface {
	// DueCompletions locks accepted sessions whose scheduled end is at or before
	// now and that have no pending no-show report and no open problem report.
	// Rows that another transaction holds are skipped.
	DueCompletions(ctx context.Context, now time.Time, limit int) ([]domain.Session, error)
	sessionOutcomeWriter
}

type CompletionRepository interface {
	TransactCompletions(context.Context, func(CompletionTransaction) error) error
}

// CompletionService completes ended sessions on behalf of the worker (D21), so
// a session the tutor never marks still counts and can be rated.
type CompletionService struct{ repo CompletionRepository }

func NewCompletions(repo CompletionRepository) *CompletionService {
	return &CompletionService{repo: repo}
}

// CompleteEndedSessionsBatch completes at most limit due sessions in one
// transaction and returns how many it completed. A session with a pending
// no-show report or an open problem report waits: the next batch after the
// coordinator's decision completes it if it is still accepted. The completion
// records actor SYSTEM and no completing tutor, and sends no e-mail. A no-show
// confirmed later still turns it into NO_SHOW (D06).
func (s *CompletionService) CompleteEndedSessionsBatch(ctx context.Context, now time.Time, limit int) (int, error) {
	if now.IsZero() || limit < 1 || limit > MaxCompletionBatchSize {
		return 0, domain.ErrBookingInvalid
	}
	now = now.UTC().Truncate(time.Microsecond)
	count := 0
	err := s.repo.TransactCompletions(ctx, func(tx CompletionTransaction) error {
		sessions, err := tx.DueCompletions(ctx, now, limit)
		if err != nil {
			return err
		}
		for _, session := range sessions {
			// The query and the domain rule must agree; the rule decides.
			if !session.CompletionDue(now) {
				continue
			}
			session.CompletedAt, session.CompletedBy = &now, ""
			if err := changeOutcome(ctx, tx, session, domain.Completed, "", "", now); err != nil {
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
