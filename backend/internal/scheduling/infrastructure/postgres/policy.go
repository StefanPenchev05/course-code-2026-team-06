package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
)

// policyColumns are the session_policies columns of migration 4, in the order
// of policyNumbers. Every session row points to one of these rows.
const policyColumns = `cancellation_deadline_hours,request_expiry_hours,strike_limit,min_booking_notice_hours,
	urgent_notice_max_hours,urgent_request_expiry_hours,urgent_start_buffer_hours,standard_start_buffer_hours`

var policyNames = [8]string{"cancellation_deadline_hours", "request_expiry_hours", "strike_limit", "min_booking_notice_hours",
	"urgent_notice_max_hours", "urgent_request_expiry_hours", "urgent_start_buffer_hours", "standard_start_buffer_hours"}

func policyNumbers(p policy.Policy) [8]int {
	h := func(d time.Duration) int { return int(d / time.Hour) }
	b := p.Booking
	return [8]int{h(b.LateCancellation), h(b.StandardAnswerTime), p.Attendance.FlagViolations, h(b.MinNotice),
		h(b.UrgentNoticeMax), h(b.UrgentAnswerTime), h(b.UrgentStartBuffer), h(b.StandardStartBuffer)}
}

// CheckPolicy compares the session_policies row of the database with the
// application policy (D19). It reads the stored rows and the row PostgreSQL
// would create by default; the trial insert is always rolled back, so nothing
// is kept. The API and the worker refuse to start on a difference, because
// Go and the database checks would then disagree about the same rule.
func CheckPolicy(ctx context.Context, db interface {
	Begin(context.Context) (pgx.Tx, error)
}, p policy.Policy) error {
	want := policyNumbers(p)
	tx, err := db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var stored int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM session_policies WHERE (`+policyColumns+`) IS DISTINCT FROM
		($1::smallint,$2::smallint,$3::smallint,$4::smallint,$5::smallint,$6::smallint,$7::smallint,$8::smallint)`,
		want[0], want[1], want[2], want[3], want[4], want[5], want[6], want[7]).Scan(&stored); err != nil {
		return err
	}
	if stored > 0 {
		return errors.New("session_policies holds rows that differ from the application policy; apply the matching migration")
	}
	var got [8]int
	if err := tx.QueryRow(ctx, `INSERT INTO session_policies DEFAULT VALUES RETURNING `+policyColumns).
		Scan(&got[0], &got[1], &got[2], &got[3], &got[4], &got[5], &got[6], &got[7]); err != nil {
		return fmt.Errorf("session_policies rejects its own default row: %w", err)
	}
	for i := range got {
		if got[i] != want[i] {
			return fmt.Errorf("session_policies.%s is %d in the database but %d in the application policy; apply the matching migration",
				policyNames[i], got[i], want[i])
		}
	}
	return nil
}
