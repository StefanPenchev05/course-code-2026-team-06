package bootstrap

import (
	"context"

	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/application"
	catalogpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/infrastructure/postgres"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	identitypg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/postgres"
	tutoring "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/application"
	tutoringpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/infrastructure/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// NewProgramChangeOperator is used by the offline command only.
func NewProgramChangeOperator(pool *pgxpool.Pool) identity.ProgramChangeRepository {
	deps := tutoringpg.Dependencies{
		Catalog:     func(tx pgx.Tx) catalog.AcademicCatalog { return catalog.New(catalogpg.InTransaction(tx)) },
		LockStudent: identitypg.LockStudent,
	}
	return identitypg.NewProgramChanges(identitypg.New(pool), func(ctx context.Context, tx pgx.Tx, student string) error {
		return tutoring.RevalidateTutorEligibilityInTransaction(ctx, tutoringpg.EligibilityInTransaction(tx, deps), student)
	})
}
