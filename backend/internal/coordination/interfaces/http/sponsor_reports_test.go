package coordinationhttp

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/domain"
)

type sponsorRepoStub struct{ calls int }

func (s *sponsorRepoStub) SponsorReportOptions(context.Context, string, time.Time) (domain.SponsorReportOptions, error) {
	s.calls++
	return domain.SponsorReportOptions{}, nil
}
func (s *sponsorRepoStub) ListSponsorReports(context.Context, string, int, int) ([]domain.SponsorReport, error) {
	s.calls++
	return nil, nil
}
func (s *sponsorRepoStub) SponsorReport(context.Context, string, string) (domain.SponsorReport, error) {
	s.calls++
	return domain.SponsorReport{}, nil
}
func (s *sponsorRepoStub) CreateSponsorReport(context.Context, string, string, string, time.Time) (domain.SponsorReport, error) {
	s.calls++
	return domain.SponsorReport{}, nil
}
func (s *sponsorRepoStub) ActiveSponsors(context.Context) ([]domain.PublicSponsor, error) {
	s.calls++
	return []domain.PublicSponsor{{Name: "Acme Foundation"}}, nil
}

func TestSponsorReportHandler(t *testing.T) {
	repo := &sponsorRepoStub{}
	h := NewSponsorReports(application.NewSponsorReports(repo, time.Now), slog.New(slog.NewTextHandler(io.Discard, nil)))
	serve := func(fn http.HandlerFunc, target string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		fn(w, httptest.NewRequest(http.MethodGet, target, nil))
		return w
	}

	w := serve(h.sponsors, "/api/v1/public/sponsors")
	if w.Code != 200 || w.Body.String() != "{\"data\":[{\"name\":\"Acme Foundation\"}]}\n" || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatal(w.Code, w.Body.String(), w.Header())
	}
	if w := serve(h.sponsors, "/api/v1/public/sponsors?limit=1"); w.Code != 400 {
		t.Fatal(w.Code)
	}
	// Without a signed-in coordinator nothing reaches the repository.
	before := repo.calls
	for _, fn := range []http.HandlerFunc{h.options, h.list, h.export} {
		if w := serve(fn, "/api/v1/coordinator/sponsor-reports"); w.Code != 403 || w.Header().Get("Content-Type") != "application/json" {
			t.Fatal(w.Code, w.Header())
		}
	}
	if repo.calls != before {
		t.Fatal("unauthorized request reached the repository")
	}

	for err, code := range map[error]int{
		errMalformed: 400, errContent: 415, errTooLarge: 413, domain.ErrForbidden: 403,
		domain.ErrSponsorReportNotFound: 404, domain.ErrSponsorReportExists: 409,
		domain.ErrInvalid: 422, domain.ErrSponsorReportChoice: 422,
		fmt.Errorf("wrapped: %w", domain.ErrSponsorReportExists): 409, io.ErrUnexpectedEOF: 500,
	} {
		w := httptest.NewRecorder()
		h.fail(w, httptest.NewRequest(http.MethodGet, "/", nil), err)
		if w.Code != code {
			t.Fatal(err, w.Code)
		}
		if code == 500 && w.Body.String() != "{\"error\":\"internal server error\"}\n" {
			t.Fatal(w.Body.String())
		}
	}
}
