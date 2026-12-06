package application

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/domain"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

type sponsorReportStub struct {
	calls                        int
	actor, id, sponsor, semester string
	limit, offset                int
	endedBy, now                 time.Time
}

func (r *sponsorReportStub) SponsorReportOptions(_ context.Context, actor string, endedBy time.Time) (domain.SponsorReportOptions, error) {
	r.calls++
	r.actor, r.endedBy = actor, endedBy
	return domain.SponsorReportOptions{}, nil
}
func (r *sponsorReportStub) ListSponsorReports(_ context.Context, actor string, limit, offset int) ([]domain.SponsorReport, error) {
	r.calls++
	r.actor, r.limit, r.offset = actor, limit, offset
	return nil, nil
}
func (r *sponsorReportStub) SponsorReport(_ context.Context, actor, id string) (domain.SponsorReport, error) {
	r.calls++
	r.actor, r.id = actor, id
	return domain.SponsorReport{}, nil
}
func (r *sponsorReportStub) CreateSponsorReport(_ context.Context, actor, sponsor, semester string, now time.Time) (domain.SponsorReport, error) {
	r.calls++
	r.actor, r.sponsor, r.semester, r.now = actor, sponsor, semester, now
	return domain.SponsorReport{}, nil
}
func (r *sponsorReportStub) ActiveSponsors(context.Context) ([]domain.PublicSponsor, error) {
	r.calls++
	return nil, nil
}

func TestSponsorReportsAuthorizationAndInput(t *testing.T) {
	ctx := context.Background()
	const id, other = "00000000-0000-0000-0000-000000000001", "00000000-0000-0000-0000-000000000002"
	now := time.Date(2027, 3, 1, 9, 30, 0, 123456789, time.FixedZone("CET", 3600))
	r := &sponsorReportStub{}
	s := NewSponsorReports(r, func() time.Time { return now })

	for _, p := range []identity.Principal{{}, {ID: id, Student: true}, {ID: id, Student: true, Tutor: true},
		{ID: id, CoordinatorFaculty: id, Suspended: true}, {ID: id, CoordinatorFaculty: id, Closed: true}} {
		_, e1 := s.Options(ctx, p)
		_, e2 := s.List(ctx, p, 25, 0)
		_, e3 := s.Get(ctx, p, other)
		_, e4 := s.Create(ctx, p, other, other)
		for _, err := range []error{e1, e2, e3, e4} {
			if !errors.Is(err, domain.ErrForbidden) {
				t.Fatal(p, err)
			}
		}
	}
	actor := identity.Principal{ID: id, CoordinatorFaculty: id}
	for _, v := range [][2]int{{0, 0}, {101, 0}, {1, -1}, {1, 100001}} {
		if _, err := s.List(ctx, actor, v[0], v[1]); !errors.Is(err, domain.ErrInvalid) {
			t.Fatal(v, err)
		}
	}
	for _, pair := range [][2]string{{"", other}, {other, "x"}, {other + "0", other}, {"../" + other, other}} {
		if _, err := s.Create(ctx, actor, pair[0], pair[1]); !errors.Is(err, domain.ErrInvalid) {
			t.Fatal(pair, err)
		}
	}
	if _, err := s.Get(ctx, actor, "not-an-id"); !errors.Is(err, domain.ErrInvalid) {
		t.Fatal(err)
	}
	if r.calls != 0 {
		t.Fatal("refused requests reached the repository", r.calls)
	}

	utc := now.UTC().Truncate(time.Microsecond)
	if _, err := s.Options(ctx, actor); err != nil || r.actor != id || !r.endedBy.Equal(utc.Add(-7*24*time.Hour)) {
		t.Fatal(err, r.endedBy)
	}
	if _, err := s.List(ctx, actor, 100, 100000); err != nil || r.limit != 101 || r.offset != 100000 {
		t.Fatal(err, r.limit, r.offset)
	}
	if _, err := s.Get(ctx, actor, other); err != nil || r.id != other {
		t.Fatal(err, r.id)
	}
	if _, err := s.Create(ctx, actor, id, other); err != nil || r.sponsor != id || r.semester != other ||
		!r.now.Equal(utc) || r.now.Location() != time.UTC || r.now.Nanosecond()%1000 != 0 {
		t.Fatal(err, r.now)
	}
	if _, err := s.Sponsors(ctx); err != nil || r.calls != 5 {
		t.Fatal(err, r.calls)
	}
}
