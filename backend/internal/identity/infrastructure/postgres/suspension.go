package postgres

import (
	"context"
	"errors"
	"sort"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type suspensionAccounts struct{ tx pgx.Tx }

func SuspensionAccounts(tx pgx.Tx) application.SuspensionAccounts { return suspensionAccounts{tx} }

func (a suspensionAccounts) LockAdministration(ctx context.Context, actor, target string) (domain.Principal, string, error) {
	ids := []string{actor}
	if target != actor {
		ids = append(ids, target)
	}
	sort.Strings(ids)
	for i, id := range ids {
		query := "SELECT id::text FROM users WHERE id=$1 FOR NO KEY UPDATE"
		// Existing tutor review locks coordinator then student; attendance does
		// the reverse. Do not wait on a second account while holding the first.
		// The owning transaction retries 55P03 after rolling back all its locks.
		if i > 0 {
			query += " NOWAIT"
		}
		var locked string
		err := a.tx.QueryRow(ctx, query, id).Scan(&locked)
		if errors.Is(err, pgx.ErrNoRows) {
			if id == actor {
				return domain.Principal{}, "", domain.ErrForbidden
			}
			return domain.Principal{}, "", domain.ErrNotFound
		}
		if err != nil {
			return domain.Principal{}, "", err
		}
	}
	faculty, err := LockCoordinatorFaculty(ctx, a.tx, actor)
	if err != nil {
		return domain.Principal{}, "", err
	}
	p, err := LockStudent(ctx, a.tx, target)
	return p, faculty, err
}

// Suspend marks an active student account as suspended and records who decided
// it, when and why.
func (a suspensionAccounts) Suspend(ctx context.Context, target domain.Principal, faculty, actor, input string, at time.Time) (domain.SuspensionDecision, error) {
	reason, err := domain.SuspensionReason(input)
	if err != nil {
		return domain.SuspensionDecision{}, err
	}
	if err := target.CanBeSuspended(); err != nil {
		return domain.SuspensionDecision{}, err
	}
	tag, err := a.tx.Exec(ctx, `UPDATE users SET is_suspended=true, suspended_at=$2,
		suspended_by_coordinator_id=$3::uuid, suspension_reason=$4
		WHERE id=$1 AND NOT is_suspended AND closed_at IS NULL`, target.ID, at, actor, reason)
	if err := oneAccount(tag, err); err != nil {
		return domain.SuspensionDecision{}, err
	}
	d := domain.SuspensionDecision{UserID: target.ID, FacultyID: faculty, ActorID: actor, WasSuspended: false, IsSuspended: true, Reason: reason, At: at}
	return a.record(ctx, d, suspendedNotice)
}

// Reinstate lifts the suspension of a suspended student account.
func (a suspensionAccounts) Reinstate(ctx context.Context, target domain.Principal, faculty, actor, input string, at time.Time) (domain.SuspensionDecision, error) {
	reason, err := domain.SuspensionReason(input)
	if err != nil {
		return domain.SuspensionDecision{}, err
	}
	if err := target.CanBeReinstated(); err != nil {
		return domain.SuspensionDecision{}, err
	}
	// Keep the last suspension metadata on reinstatement; its original reason
	// remains intact, including on legacy accounts without a history backfill.
	tag, err := a.tx.Exec(ctx, `UPDATE users SET is_suspended=false
		WHERE id=$1 AND is_suspended AND closed_at IS NULL`, target.ID)
	if err := oneAccount(tag, err); err != nil {
		return domain.SuspensionDecision{}, err
	}
	d := domain.SuspensionDecision{UserID: target.ID, FacultyID: faculty, ActorID: actor, WasSuspended: true, IsSuspended: false, Reason: reason, At: at}
	return a.record(ctx, d, reinstatedNotice)
}

// oneAccount turns an update that changed no account into a conflict: the
// account changed or closed after it was locked and checked.
func oneAccount(tag pgconn.CommandTag, err error) error {
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return domain.ErrConflict
	}
	return nil
}

// accountNotice is the e-mail queued for the account holder after a decision.
type accountNotice struct{ kind, subject, body string }

var (
	suspendedNotice = accountNotice{"USER_SUSPENDED", "Tutti account suspended",
		"Your Tutti account has been suspended. Contact your home-faculty coordinator for information."}
	reinstatedNotice = accountNotice{"USER_REINSTATED", "Tutti account reinstated",
		"Your account suspension has been lifted. Existing verification and tutoring eligibility requirements still apply."}
)

// record appends the decision to the account history and queues the notice,
// both in the caller's transaction (NFR12, FR7).
func (a suspensionAccounts) record(ctx context.Context, d domain.SuspensionDecision, notice accountNotice) (domain.SuspensionDecision, error) {
	err := a.tx.QueryRow(ctx, `INSERT INTO user_suspension_history
		(user_id,faculty_id,changed_by_coordinator_id,was_suspended,is_suspended,reason,changed_at)
		VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id::text`, d.UserID, d.FacultyID, d.ActorID, d.WasSuspended, d.IsSuspended, d.Reason, d.At).Scan(&d.ID)
	if err != nil {
		return domain.SuspensionDecision{}, err
	}
	_, err = a.tx.Exec(ctx, `INSERT INTO notifications(recipient_user_id,type,subject,body,deduplication_key)
		VALUES($1,$2::text::notification_type,$3,$4,$5)`, d.UserID, notice.kind, notice.subject, notice.body, "account-decision:"+d.ID)
	if err != nil {
		return domain.SuspensionDecision{}, err
	}
	return d, nil
}
