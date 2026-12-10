package application

import (
	"context"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

// SuspensionAccounts is a transaction-bound capability. LockAdministration locks
// both accounts, rechecks the active coordinator and locks the target membership.
// Suspend and Reinstate each persist the account, its history row and the
// account notice in the same transaction. They are two methods, not one method
// with a flag, so the caller passes only data (no control coupling).
type SuspensionAccounts interface {
	LockAdministration(ctx context.Context, actor, target string) (domain.Principal, string, error)
	Suspend(ctx context.Context, target domain.Principal, faculty, actor, reason string, at time.Time) (domain.SuspensionDecision, error)
	Reinstate(ctx context.Context, target domain.Principal, faculty, actor, reason string, at time.Time) (domain.SuspensionDecision, error)
}
