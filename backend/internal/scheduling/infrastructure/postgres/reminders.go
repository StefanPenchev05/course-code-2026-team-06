package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
)

const reminderKind = "SESSION_REMINDER"

// unsentReminders selects reminders that no delivery attempt holds. A claimed
// reminder is already being sent and stays; it is followed by any later e-mail.
const unsentReminders = `DELETE FROM notifications n USING tutoring_sessions s
	WHERE n.session_id=s.id AND n.type='SESSION_REMINDER' AND n.email_status='PENDING' AND n.claim_token IS NULL`

// TransactReminders runs one reminder batch. Reminders use none of the booking
// dependencies, so the worker may pass empty BookingDependencies.
func (r *BookingRepository) TransactReminders(ctx context.Context, work func(application.ReminderTransaction) error) error {
	return pgx.BeginFunc(ctx, r.db, func(tx pgx.Tx) error { return work(&bookingTx{tx, r.deps}) })
}

// WithdrawStaleReminders deletes unsent reminders of sessions that are no
// longer accepted or have started, for example while e-mail delivery was down.
func (r *BookingRepository) WithdrawStaleReminders(ctx context.Context, now time.Time) (int, error) {
	tag, err := r.db.Exec(ctx, unsentReminders+` AND (s.status<>'ACCEPTED' OR s.starts_at<=$1)`, now)
	if err != nil {
		return 0, err
	}
	return int(tag.RowsAffected()), nil
}

// DueReminders mirrors domain.Session.ReminderDue: accepted, starting within
// the reminder lead, accepted at least the lead before the start, and without a
// reminder row yet. The partial index of migration 21 serves the start range.
func (t *bookingTx) DueReminders(ctx context.Context, now time.Time, limit int) ([]domain.Session, error) {
	return collectSessions(t.tx.Query(ctx, sessionView+`
		WHERE s.status='ACCEPTED' AND s.starts_at>$1 AND s.starts_at<=$1+$3::bigint*interval '1 microsecond'
		  AND s.responded_at<=s.starts_at-$3::bigint*interval '1 microsecond'
		  AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.session_id=s.id AND n.type='SESSION_REMINDER')
		ORDER BY s.starts_at,s.id LIMIT $2 FOR UPDATE OF s SKIP LOCKED`, now, limit, domain.ReminderLead().Microseconds()))
}

// QueueReminder queues one generic reminder per participant. The outbox key
// makes it idempotent, so a repeated poll never sends a second reminder.
func (t *bookingTx) QueueReminder(ctx context.Context, s domain.Session) error {
	_, err := t.tx.Exec(ctx, `
		INSERT INTO notifications (recipient_user_id,type,subject,body,session_id,deduplication_key)
		SELECT recipient::uuid,'SESSION_REMINDER',$2,$3,$4::text::uuid,$5
		FROM unnest($1::text[]) AS reminders(recipient)
		ON CONFLICT (recipient_user_id,deduplication_key) DO NOTHING`,
		[]string{s.StudentID, s.TutorID}, domain.ReminderSubject, domain.ReminderBody, s.ID, "session:"+s.ID+":"+reminderKind)
	return err
}
