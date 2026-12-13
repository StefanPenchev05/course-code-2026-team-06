package application

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/application"
	identityapp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

type suspensionFixture struct {
	calls          []string
	target         identity.Principal
	home, faculty  string
	err, commitErr error
}

func (f *suspensionFixture) Transact(_ context.Context, work func(SuspensionTx) error) error {
	f.calls = append(f.calls, "transaction")
	if err := work(f); err != nil {
		return err
	}
	return f.commitErr
}
func (f *suspensionFixture) Accounts() identityapp.SuspensionAccounts { return f }
func (f *suspensionFixture) Catalog() catalog.AcademicCatalog         { return f }
func (f *suspensionFixture) Sessions() SuspensionSessions             { return f }
func (f *suspensionFixture) LockAdministration(context.Context, string, string) (identity.Principal, string, error) {
	f.calls = append(f.calls, "authority")
	return f.target, f.faculty, f.err
}
func (f *suspensionFixture) GetProgramFaculty(context.Context, string) (string, error) {
	f.calls = append(f.calls, "home")
	return f.home, nil
}
func (f *suspensionFixture) SubjectBelongsToProgram(context.Context, string, string) (bool, error) {
	panic("unexpected eligibility mutation")
}
func (f *suspensionFixture) Suspend(_ context.Context, p identity.Principal, faculty, actor, reason string, at time.Time) (identity.SuspensionDecision, error) {
	f.calls = append(f.calls, "suspend")
	return identity.SuspensionDecision{ID: "decision", UserID: p.ID, FacultyID: faculty, ActorID: actor, Reason: reason, IsSuspended: true, WasSuspended: p.Suspended, At: at}, nil
}
func (f *suspensionFixture) Reinstate(_ context.Context, p identity.Principal, faculty, actor, reason string, at time.Time) (identity.SuspensionDecision, error) {
	f.calls = append(f.calls, "reinstate")
	return identity.SuspensionDecision{ID: "decision", UserID: p.ID, FacultyID: faculty, ActorID: actor, Reason: reason, IsSuspended: false, WasSuspended: p.Suspended, At: at}, nil
}
func (f *suspensionFixture) CancelFuture(context.Context, string, string, string, time.Time) (int, error) {
	f.calls = append(f.calls, "sessions")
	return 3, nil
}

// decision is SuspensionService.Suspend or SuspensionService.Reinstate.
type decision func(*SuspensionService, context.Context, identity.Principal, string, string) (SuspensionResult, error)

func TestSuspensionAuthorizationAndAtomicResult(t *testing.T) {
	const id = "00000000-0000-0000-0000-000000000025"
	at := time.Date(2030, 1, 1, 0, 0, 0, 0, time.UTC)
	actor := identity.Principal{ID: id, CoordinatorFaculty: "stale"}
	cases := []struct {
		name      string
		run       decision
		suspended bool // the target's state before the decision
		want      string
		cancelled int
	}{
		{"suspend", (*SuspensionService).Suspend, false, "transaction,authority,home,suspend,sessions", 3},
		{"reinstate", (*SuspensionService).Reinstate, true, "transaction,authority,home,reinstate", 0},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			for _, p := range []identity.Principal{{}, {ID: id, Student: true}, {ID: id, Tutor: true}, {ID: id, CoordinatorFaculty: "a", Suspended: true}, {ID: id, CoordinatorFaculty: "a", Closed: true}} {
				f := &suspensionFixture{}
				if _, err := c.run(NewSuspension(f, func() time.Time { return at }), context.Background(), p, id, "reason"); !errors.Is(err, identity.ErrForbidden) || len(f.calls) != 0 {
					t.Fatal(err, f.calls)
				}
			}
			f := &suspensionFixture{target: identity.Principal{ID: id, Student: true, Suspended: c.suspended}, home: "current", faculty: "current"}
			s := NewSuspension(f, func() time.Time { return at })
			got, err := c.run(s, context.Background(), actor, id, " Révision ")
			if err != nil || got.Decision.Reason != "Révision" || got.Decision.IsSuspended == c.suspended ||
				got.CancelledSessions != c.cancelled || strings.Join(f.calls, ",") != c.want {
				t.Fatal(got, err, f.calls)
			}
			// The wrong current state is refused before any account write.
			f.calls, f.target.Suspended = nil, !c.suspended
			if _, err := c.run(s, context.Background(), actor, id, "reason"); !errors.Is(err, identity.ErrConflict) || strings.Join(f.calls, ",") != "transaction,authority,home" {
				t.Fatal(err, f.calls)
			}
			f.target.Suspended = c.suspended
			f.home = "other"
			if _, err := c.run(s, context.Background(), actor, id, "reason"); !errors.Is(err, identity.ErrNotFound) {
				t.Fatal(err)
			}
			f.home = "current"
			f.commitErr = errors.New("commit failed")
			if got, err := c.run(s, context.Background(), actor, id, "reason"); err == nil || got.Decision.ID != "" {
				t.Fatal(got, err)
			}
			f.commitErr = nil
			f.err = identity.ErrForbidden
			if _, err := c.run(s, context.Background(), actor, id, "reason"); !errors.Is(err, identity.ErrForbidden) {
				t.Fatal(err)
			}
		})
	}
}
