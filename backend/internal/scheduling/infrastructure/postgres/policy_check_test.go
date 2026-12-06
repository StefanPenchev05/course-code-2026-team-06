package postgres

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
)

// fakePolicyDB answers the two queries of CheckPolicy without a database: the
// distinct stored rows of session_policies and the row its defaults create.
type fakePolicyDB struct {
	stored     [][8]int
	defaults   [8]int
	insertErr  error
	rolledBack bool
}

func (d *fakePolicyDB) Begin(context.Context) (pgx.Tx, error) { return &fakePolicyTx{db: d}, nil }

// fakePolicyTx implements only the methods CheckPolicy calls.
type fakePolicyTx struct {
	pgx.Tx
	db *fakePolicyDB
}

func (t *fakePolicyTx) Query(_ context.Context, sql string, _ ...any) (pgx.Rows, error) {
	if !strings.HasPrefix(sql, "SELECT DISTINCT") {
		return nil, errors.New("unexpected query: " + sql)
	}
	return &fakePolicyRows{rows: t.db.stored, next: -1}, nil
}

func (t *fakePolicyTx) QueryRow(_ context.Context, sql string, _ ...any) pgx.Row {
	if !strings.HasPrefix(sql, "INSERT INTO session_policies DEFAULT VALUES") {
		return fakePolicyRow{err: errors.New("unexpected query: " + sql)}
	}
	return fakePolicyRow{values: t.db.defaults, err: t.db.insertErr}
}

func (t *fakePolicyTx) Rollback(context.Context) error {
	t.db.rolledBack = true
	return nil
}

type fakePolicyRows struct {
	pgx.Rows
	rows [][8]int
	next int
}

func (r *fakePolicyRows) Next() bool {
	r.next++
	return r.next < len(r.rows)
}

func (r *fakePolicyRows) Scan(dest ...any) error { return scanPolicyInts(r.rows[r.next], dest) }
func (r *fakePolicyRows) Close()                 {}
func (r *fakePolicyRows) Err() error             { return nil }

type fakePolicyRow struct {
	values [8]int
	err    error
}

func (r fakePolicyRow) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	return scanPolicyInts(r.values, dest)
}

func scanPolicyInts(values [8]int, dest []any) error {
	if len(dest) != len(values) {
		return errors.New("wrong number of columns")
	}
	for i, d := range dest {
		*d.(*int) = values[i]
	}
	return nil
}

func TestCheckPolicy(t *testing.T) {
	ctx := context.Background()
	current := policy.Current()
	same := policyNumbers(current)

	// Stored rows and defaults agree, with and without stored rows; nothing is kept.
	for _, db := range []*fakePolicyDB{{stored: [][8]int{same}, defaults: same}, {defaults: same}} {
		if err := CheckPolicy(ctx, db, current); err != nil || !db.rolledBack {
			t.Fatalf("matching database refused or not rolled back: %v", err)
		}
	}

	// A changed number is named whether or not the table already has rows.
	changed := current
	changed.Booking.MinNotice += time.Hour
	for source, db := range map[string]*fakePolicyDB{
		"a stored row":        {stored: [][8]int{same}, defaults: same},
		"the column defaults": {defaults: same},
	} {
		want := "session_policies.min_booking_notice_hours is 3 in " + source + " but 4 in the application policy"
		if err := CheckPolicy(ctx, db, changed); err == nil || !strings.Contains(err.Error(), want) {
			t.Fatalf("%s: got %v, want %q", source, err, want)
		}
	}

	// A stored row that differs from the defaults is reported before the defaults are tried.
	old := same
	old[0] = 48
	db := &fakePolicyDB{stored: [][8]int{old}, defaults: same}
	if err := CheckPolicy(ctx, db, current); err == nil || !strings.Contains(err.Error(), "cancellation_deadline_hours is 48 in a stored row") {
		t.Fatal(err)
	}

	// Defaults that break the table's own checks are reported as such.
	db = &fakePolicyDB{defaults: same, insertErr: errors.New("check violation")}
	if err := CheckPolicy(ctx, db, current); err == nil || !strings.Contains(err.Error(), "rejects its own default row") {
		t.Fatal(err)
	}
}
