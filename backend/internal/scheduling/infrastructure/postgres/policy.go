package postgres

import (
	"context"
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

// CheckPolicy compares the session_policies table with the application policy
// (D19): every stored row, and the row PostgreSQL would create from the column
// defaults. That default row is tried in a transaction that is always rolled
// back, so nothing is kept. The API and the worker refuse to start on a
// difference, because Go and the database checks would then disagree about the
// same rule. The error names the first column that differs.
func CheckPolicy(ctx context.Context, db interface {
	Begin(context.Context) (pgx.Tx, error)
}, p policy.Policy) error {
	want := policyNumbers(p)
	tx, err := db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// The checks of migration 4 keep every row equal, so there is one distinct row at most.
	rows, err := tx.Query(ctx, `SELECT DISTINCT `+policyColumns+` FROM session_policies`)
	if err != nil {
		return err
	}
	var stored [][8]int
	for rows.Next() {
		var got [8]int
		if err := rows.Scan(&got[0], &got[1], &got[2], &got[3], &got[4], &got[5], &got[6], &got[7]); err != nil {
			rows.Close()
			return err
		}
		stored = append(stored, got)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	for _, got := range stored {
		if err := comparePolicy(got, want, "a stored row"); err != nil {
			return err
		}
	}
	var got [8]int
	if err := tx.QueryRow(ctx, `INSERT INTO session_policies DEFAULT VALUES RETURNING `+policyColumns).
		Scan(&got[0], &got[1], &got[2], &got[3], &got[4], &got[5], &got[6], &got[7]); err != nil {
		return fmt.Errorf("session_policies rejects its own default row: %w", err)
	}
	return comparePolicy(got, want, "the column defaults")
}

// comparePolicy names the first session_policies column that differs from the
// application policy; source says where the database value came from.
func comparePolicy(got, want [8]int, source string) error {
	for i := range got {
		if got[i] != want[i] {
			return fmt.Errorf("session_policies.%s is %d in %s but %d in the application policy; apply the matching migration",
				policyNames[i], got[i], source, want[i])
		}
	}
	return nil
}
