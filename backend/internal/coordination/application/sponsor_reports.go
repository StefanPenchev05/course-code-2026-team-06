package application

import (
	"context"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/domain"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

// SponsorReportRepository resolves the coordinator's faculty itself, so a
// report is always about the faculty the coordinator belongs to now (D17).
type SponsorReportRepository interface {
	SponsorReportOptions(ctx context.Context, actor string, endedBy time.Time) (domain.SponsorReportOptions, error)
	ListSponsorReports(ctx context.Context, actor string, limit, offset int) ([]domain.SponsorReport, error)
	SponsorReport(ctx context.Context, actor, id string) (domain.SponsorReport, error)
	CreateSponsorReport(ctx context.Context, actor, sponsor, semester string, now time.Time) (domain.SponsorReport, error)
	ActiveSponsors(ctx context.Context) ([]domain.PublicSponsor, error)
}

// SponsorReportService makes anonymous sponsor reports (FR21) and lists the
// sponsors the app acknowledges (FR22).
type SponsorReportService struct {
	repo SponsorReportRepository
	now  func() time.Time
}

func NewSponsorReports(repo SponsorReportRepository, now func() time.Time) *SponsorReportService {
	return &SponsorReportService{repo: repo, now: now}
}

func (s *SponsorReportService) clock() time.Time { return s.now().UTC().Truncate(time.Microsecond) }

// Options lists every sponsor and the semesters that can be reported now.
func (s *SponsorReportService) Options(ctx context.Context, actor identity.Principal) (domain.SponsorReportOptions, error) {
	if !actor.Coordinator() {
		return domain.SponsorReportOptions{}, domain.ErrForbidden
	}
	return s.repo.SponsorReportOptions(ctx, actor.ID, s.clock().Add(-domain.SponsorReportDelay()))
}

// List returns the reports of the coordinator's faculty, newest first. Every
// coordinator of the faculty sees them all. One extra row tells whether more exist.
func (s *SponsorReportService) List(ctx context.Context, actor identity.Principal, limit, offset int) ([]domain.SponsorReport, error) {
	if !actor.Coordinator() {
		return nil, domain.ErrForbidden
	}
	if limit < 1 || limit > 100 || offset < 0 || offset > 100000 {
		return nil, domain.ErrInvalid
	}
	return s.repo.ListSponsorReports(ctx, actor.ID, limit+1, offset)
}

// Get returns one report of the coordinator's faculty; others are not found.
func (s *SponsorReportService) Get(ctx context.Context, actor identity.Principal, id string) (domain.SponsorReport, error) {
	if !actor.Coordinator() {
		return domain.SponsorReport{}, domain.ErrForbidden
	}
	if !attendanceID.MatchString(id) {
		return domain.SponsorReport{}, domain.ErrInvalid
	}
	return s.repo.SponsorReport(ctx, actor.ID, id)
}

// Create stores a new report for one sponsor and one whole past semester.
// The first report of a faculty and semester fixes the figures; later
// reports for other sponsors copy them instead of counting again (D17).
func (s *SponsorReportService) Create(ctx context.Context, actor identity.Principal, sponsor, semester string) (domain.SponsorReport, error) {
	if !actor.Coordinator() {
		return domain.SponsorReport{}, domain.ErrForbidden
	}
	if !attendanceID.MatchString(sponsor) || !attendanceID.MatchString(semester) {
		return domain.SponsorReport{}, domain.ErrInvalid
	}
	return s.repo.CreateSponsorReport(ctx, actor.ID, sponsor, semester, s.clock())
}

// Sponsors lists the active sponsors by name for everyone (FR22, D18).
func (s *SponsorReportService) Sponsors(ctx context.Context) ([]domain.PublicSponsor, error) {
	return s.repo.ActiveSponsors(ctx)
}
