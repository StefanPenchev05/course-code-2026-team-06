package application

import (
	"context"
	"strings"
	"time"

	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/application"
	identityapp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

type SuspensionSessions interface {
	CancelFuture(ctx context.Context, target, actor, decision string, at time.Time) (int, error)
}

type SuspensionTx interface {
	Accounts() identityapp.SuspensionAccounts
	Catalog() catalog.AcademicCatalog
	Sessions() SuspensionSessions
}

type SuspensionRepository interface {
	Transact(context.Context, func(SuspensionTx) error) error
}

type SuspensionResult struct {
	Decision          identity.SuspensionDecision
	CancelledSessions int
}

type SuspensionService struct {
	repo SuspensionRepository
	now  func() time.Time
}

func NewSuspension(repo SuspensionRepository, now func() time.Time) *SuspensionService {
	return &SuspensionService{repo, now}
}

// Suspend suspends a student of the coordinator's home faculty and cancels the
// student's future requested or accepted sessions in both roles, without
// strikes, in one transaction (FR19, UC14).
func (s *SuspensionService) Suspend(ctx context.Context, actor identity.Principal, id, reason string) (SuspensionResult, error) {
	return s.administer(ctx, actor, id, reason, func(tx SuspensionTx, d accountDecision) (SuspensionResult, error) {
		if err := d.target.CanBeSuspended(); err != nil {
			return SuspensionResult{}, err
		}
		decision, err := tx.Accounts().Suspend(ctx, d.target, d.faculty, d.actor, d.reason, d.at)
		if err != nil {
			return SuspensionResult{}, err
		}
		cancelled, err := tx.Sessions().CancelFuture(ctx, d.target.ID, d.actor, decision.ID, d.at)
		return SuspensionResult{Decision: decision, CancelledSessions: cancelled}, err
	})
}

// Reinstate lifts the suspension of a student of the coordinator's home
// faculty. Sessions cancelled by the suspension stay cancelled.
func (s *SuspensionService) Reinstate(ctx context.Context, actor identity.Principal, id, reason string) (SuspensionResult, error) {
	return s.administer(ctx, actor, id, reason, func(tx SuspensionTx, d accountDecision) (SuspensionResult, error) {
		if err := d.target.CanBeReinstated(); err != nil {
			return SuspensionResult{}, err
		}
		decision, err := tx.Accounts().Reinstate(ctx, d.target, d.faculty, d.actor, d.reason, d.at)
		return SuspensionResult{Decision: decision}, err
	})
}

// accountDecision is what Suspend and Reinstate receive once the target is
// locked and known to belong to the coordinator's home faculty.
type accountDecision struct {
	target                 identity.Principal
	faculty, actor, reason string
	at                     time.Time
}

// administer runs the steps both decisions share: it checks the caller and the
// input, locks both accounts, checks the target's current home faculty and then
// runs decide in the same transaction.
func (s *SuspensionService) administer(ctx context.Context, actor identity.Principal, id, input string,
	decide func(SuspensionTx, accountDecision) (SuspensionResult, error)) (SuspensionResult, error) {
	if !actor.Coordinator() || !attendanceID.MatchString(actor.ID) {
		return SuspensionResult{}, identity.ErrForbidden
	}
	reason, err := identity.SuspensionReason(input)
	if err != nil || !attendanceID.MatchString(id) {
		return SuspensionResult{}, identity.ErrInvalid
	}
	var result SuspensionResult
	err = s.repo.Transact(ctx, func(tx SuspensionTx) error {
		// A retry must never retain output from an aborted transaction.
		result = SuspensionResult{}
		coordinator := strings.ToLower(actor.ID)
		target, faculty, err := tx.Accounts().LockAdministration(ctx, coordinator, strings.ToLower(id))
		if err != nil {
			return err
		}
		home, err := tx.Catalog().GetProgramFaculty(ctx, target.ProgramID)
		if err != nil {
			return err
		}
		if home != faculty {
			return identity.ErrNotFound
		}
		at := s.now().UTC().Truncate(time.Microsecond)
		if at.IsZero() {
			return identity.ErrInvalid
		}
		result, err = decide(tx, accountDecision{target: target, faculty: home, actor: coordinator, reason: reason, at: at})
		return err
	})
	if err != nil {
		return SuspensionResult{}, err
	}
	return result, nil
}
