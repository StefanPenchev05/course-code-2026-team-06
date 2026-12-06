package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/domain"
	feedback "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/feedback/application"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

type SponsorReportDependencies struct {
	// ReadFaculty and LockFaculty resolve the coordinator's current faculty.
	ReadFaculty func(context.Context, pgx.Tx, string) (string, error)
	LockFaculty func(context.Context, pgx.Tx, string) (string, error)
	// Activity counts completed sessions; it is published by Feedback.
	Activity func(pgx.Tx) feedback.SemesterActivityQueries
}

type SponsorReportRepository struct {
	db   *pgxpool.Pool
	deps SponsorReportDependencies
}

func NewSponsorReports(db *pgxpool.Pool, deps SponsorReportDependencies) *SponsorReportRepository {
	return &SponsorReportRepository{db, deps}
}

// sponsorReportView reads stored snapshots of one faculty. It returns names
// of the sponsor, faculty and semester only, never of a person.
const sponsorReportView = `
	SELECT r.id::text,sp.name,f.name,se.name,to_char(r.period_start,'YYYY-MM-DD'),to_char(r.period_end,'YYYY-MM-DD'),
		r.created_at,r.active_users::int8,r.sessions_held::int8,r.average_feedback::float8
	FROM sponsor_reports r
	JOIN sponsors sp ON sp.id=r.sponsor_id
	JOIN faculties f ON f.id=r.faculty_id
	JOIN semesters se ON se.id=r.semester_id
	WHERE r.faculty_id=$1`

func scanSponsorReport(row interface{ Scan(...any) error }) (domain.SponsorReport, error) {
	var r domain.SponsorReport
	err := row.Scan(&r.ID, &r.SponsorName, &r.FacultyName, &r.SemesterName, &r.PeriodStart, &r.PeriodEnd, &r.CreatedAt,
		&r.ActiveUsers, &r.SessionsHeld, &r.AverageRating)
	r.CreatedAt = r.CreatedAt.UTC()
	r.FiguresHidden = r.Hidden()
	return r, err
}

// read runs fn in one read-only snapshot after resolving the faculty there.
func (r *SponsorReportRepository) read(ctx context.Context, actor string, fn func(tx pgx.Tx, faculty string) error) error {
	return pgx.BeginTxFunc(ctx, r.db, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly}, func(tx pgx.Tx) error {
		faculty, err := r.deps.ReadFaculty(ctx, tx, actor)
		if errors.Is(err, identity.ErrForbidden) {
			return domain.ErrForbidden
		}
		if err != nil {
			return err
		}
		return fn(tx, faculty)
	})
}

func (r *SponsorReportRepository) SponsorReportOptions(ctx context.Context, actor string, endedBy time.Time) (domain.SponsorReportOptions, error) {
	options := domain.SponsorReportOptions{Sponsors: []domain.Sponsor{}, Semesters: []domain.ReportableSemester{}}
	err := r.read(ctx, actor, func(tx pgx.Tx, _ string) error {
		rows, err := tx.Query(ctx, `SELECT id::text,name,is_active FROM sponsors ORDER BY is_active DESC,name,id`)
		if err != nil {
			return err
		}
		options.Sponsors, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Sponsor, error) {
			var s domain.Sponsor
			return s, row.Scan(&s.ID, &s.Name, &s.IsActive)
		})
		if err != nil {
			return err
		}
		// Whole semesters that ended at least the report delay ago, newest first.
		rows, err = tx.Query(ctx, `SELECT id::text,name,starts_at,ends_at FROM semesters
			WHERE ends_at<=$1 ORDER BY ends_at DESC,id LIMIT 20`, endedBy)
		if err != nil {
			return err
		}
		options.Semesters, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.ReportableSemester, error) {
			var s domain.ReportableSemester
			err := row.Scan(&s.ID, &s.Name, &s.StartsAt, &s.EndsAt)
			s.StartsAt, s.EndsAt = s.StartsAt.UTC(), s.EndsAt.UTC()
			return s, err
		})
		return err
	})
	return options, err
}

func (r *SponsorReportRepository) ListSponsorReports(ctx context.Context, actor string, limit, offset int) ([]domain.SponsorReport, error) {
	if limit < 1 || limit > 101 || offset < 0 || offset > 100000 {
		return nil, domain.ErrInvalid
	}
	reports := []domain.SponsorReport{}
	err := r.read(ctx, actor, func(tx pgx.Tx, faculty string) error {
		rows, err := tx.Query(ctx, sponsorReportView+` ORDER BY r.created_at DESC,r.id DESC LIMIT $2 OFFSET $3`, faculty, limit, offset)
		if err != nil {
			return err
		}
		reports, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.SponsorReport, error) { return scanSponsorReport(row) })
		return err
	})
	return reports, err
}

func (r *SponsorReportRepository) SponsorReport(ctx context.Context, actor, id string) (domain.SponsorReport, error) {
	var report domain.SponsorReport
	err := r.read(ctx, actor, func(tx pgx.Tx, faculty string) error {
		var err error
		report, err = scanSponsorReport(tx.QueryRow(ctx, sponsorReportView+` AND r.id=$2`, faculty, id))
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.ErrSponsorReportNotFound
		}
		return err
	})
	return report, err
}

// CreateSponsorReport stores a snapshot. Reports of one faculty and semester
// are made one at a time, so the first one fixes the figures and every later
// one, for another sponsor, copies them (D17).
func (r *SponsorReportRepository) CreateSponsorReport(ctx context.Context, actor, sponsor, semester string, now time.Time) (domain.SponsorReport, error) {
	var report domain.SponsorReport
	err := pgx.BeginFunc(ctx, r.db, func(tx pgx.Tx) error {
		faculty, err := r.deps.LockFaculty(ctx, tx, actor)
		if errors.Is(err, identity.ErrForbidden) {
			return domain.ErrForbidden
		}
		if err != nil {
			return err
		}
		var endsAt time.Time
		err = tx.QueryRow(ctx, `SELECT se.ends_at FROM semesters se JOIN sponsors sp ON sp.id=$2::uuid WHERE se.id=$1::uuid`,
			semester, sponsor).Scan(&endsAt)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && !domain.SemesterReportable(endsAt, now)) {
			return domain.ErrSponsorReportChoice
		}
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended('tutti:sponsor-report:'||$1::text||':'||$2::text,0))`,
			faculty, semester); err != nil {
			return err
		}
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM sponsor_reports
			WHERE faculty_id=$1::uuid AND semester_id=$2::uuid AND sponsor_id=$3::uuid)`, faculty, semester, sponsor).Scan(&exists); err != nil {
			return err
		}
		if exists {
			return domain.ErrSponsorReportExists
		}
		var figures domain.SponsorFigures
		err = tx.QueryRow(ctx, `SELECT active_users::int8,sessions_held::int8,average_feedback::float8 FROM sponsor_reports
			WHERE faculty_id=$1::uuid AND semester_id=$2::uuid ORDER BY created_at,id LIMIT 1`, faculty, semester).
			Scan(&figures.ActiveUsers, &figures.SessionsHeld, &figures.AverageRating)
		if errors.Is(err, pgx.ErrNoRows) {
			activity, err := r.deps.Activity(tx).SemesterActivity(ctx, faculty, semester)
			if err != nil {
				return err
			}
			figures = domain.NewSponsorFigures(activity.ActiveUsers, activity.CompletedSessions, activity.RatingCount, activity.AverageRating)
		} else if err != nil {
			return err
		}
		// The period is the semester's first and last day in Luxembourg time.
		var id string
		if err := tx.QueryRow(ctx, `
			INSERT INTO sponsor_reports (sponsor_id,faculty_id,semester_id,prepared_by_coordinator_id,period_start,period_end,
				created_at,active_users,sessions_held,average_feedback)
			SELECT $1::uuid,$2::uuid,se.id,$3::uuid,(se.starts_at AT TIME ZONE 'Europe/Luxembourg')::date,
				((se.ends_at-interval '1 microsecond') AT TIME ZONE 'Europe/Luxembourg')::date,$5::timestamptz,$6::int,$7::int,$8::numeric
			FROM semesters se WHERE se.id=$4::uuid
			RETURNING id::text`, sponsor, faculty, actor, semester, now,
			figures.ActiveUsers, figures.SessionsHeld, figures.AverageRating).Scan(&id); err != nil {
			return err
		}
		report, err = scanSponsorReport(tx.QueryRow(ctx, sponsorReportView+` AND r.id=$2`, faculty, id))
		return err
	})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return domain.SponsorReport{}, domain.ErrSponsorReportExists
	}
	return report, err
}

// ActiveSponsors are acknowledged to everyone, also before signing in (FR22).
func (r *SponsorReportRepository) ActiveSponsors(ctx context.Context) ([]domain.PublicSponsor, error) {
	rows, err := r.db.Query(ctx, `SELECT name FROM sponsors WHERE is_active ORDER BY name,id LIMIT 50`)
	if err != nil {
		return nil, err
	}
	sponsors, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.PublicSponsor, error) {
		var s domain.PublicSponsor
		return s, row.Scan(&s.Name)
	})
	if sponsors == nil && err == nil {
		sponsors = []domain.PublicSponsor{}
	}
	return sponsors, err
}
