package bootstrap

import (
	"context"
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/application"
	catalogpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/infrastructure/postgres"
	coordinationpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/infrastructure/postgres"
	identitypg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/postgres"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
	scheduling "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/application"
	schedulingpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/infrastructure/postgres"
	tutoringpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/infrastructure/postgres"
)

func openDatabase(ctx context.Context) (*pgxpool.Pool, error) {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return nil, errors.New("DATABASE_URL is required")
	}
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		return nil, errors.New("invalid PostgreSQL connection configuration")
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, errors.New("could not connect to PostgreSQL")
	}
	return pool, nil
}

// checkPolicy refuses to start when the business-rule numbers contradict each
// other or the database checks different ones (D19).
func checkPolicy(ctx context.Context, pool *pgxpool.Pool) error {
	if err := policy.Current().Validate(); err != nil {
		return fmt.Errorf("invalid business policy: %w", err)
	}
	return schedulingpg.CheckPolicy(ctx, pool, policy.Current())
}

func newBookingService(pool *pgxpool.Pool) *scheduling.BookingService {
	repo := schedulingpg.NewBooking(pool, schedulingpg.BookingDependencies{
		LockStudent: identitypg.LockStudent,
		Catalog:     func(tx pgx.Tx) catalog.AcademicCatalog { return catalog.New(catalogpg.InTransaction(tx)) },
		Offerings:   tutoringpg.BookingOfferings,
		Discipline:  coordinationpg.Discipline,
	})
	return scheduling.NewBooking(repo, time.Now)
}

// newReminderService needs no booking dependencies: reminders only read
// sessions and write the outbox (D16).
func newReminderService(pool *pgxpool.Pool) *scheduling.ReminderService {
	return scheduling.NewReminders(schedulingpg.NewBooking(pool, schedulingpg.BookingDependencies{}))
}

// newCompletionService needs no booking dependencies either: completing an
// ended session only updates the session and its history (D21).
func newCompletionService(pool *pgxpool.Pool) *scheduling.CompletionService {
	return scheduling.NewCompletions(schedulingpg.NewBooking(pool, schedulingpg.BookingDependencies{}))
}
