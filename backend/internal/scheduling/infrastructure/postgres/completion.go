package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
)

// TransactCompletions runs one automatic completion batch (D21). Like the
// reminders, it uses none of the booking dependencies, so the worker may pass
// empty BookingDependencies.
func (r *BookingRepository) TransactCompletions(ctx context.Context, work func(application.CompletionTransaction) error) error {
	return pgx.BeginFunc(ctx, r.db, func(tx pgx.Tx) error { return work(&bookingTx{tx, r.deps}) })
}

// DueCompletions mirrors domain.Session.CompletionDue and adds what only the
// database knows: no pending no-show report and no open problem report about
// the session. The partial index of migration 24 serves the end range.
func (t *bookingTx) DueCompletions(ctx context.Context, now time.Time, limit int) ([]domain.Session, error) {
	return collectSessions(t.tx.Query(ctx, sessionView+`
		WHERE s.status='ACCEPTED' AND s.ends_at<=$1
		  AND NOT EXISTS (SELECT 1 FROM attendance_reports a WHERE a.session_id=s.id AND a.status='PENDING')
		  AND NOT EXISTS (SELECT 1 FROM issue_reports i WHERE i.session_id=s.id AND i.status='OPEN')
		ORDER BY s.ends_at,s.id LIMIT $2 FOR UPDATE OF s SKIP LOCKED`, now, limit))
}
