package domain

import (
	"strings"
	"testing"
	"time"
)

func TestSponsorFiguresHideSmallGroups(t *testing.T) {
	average := 4.25
	for _, tc := range []struct {
		people, sessions, ratings int64
		average                   *float64
		hidden, averageShown      bool
	}{
		{0, 0, 0, nil, true, false},
		{4, 30, 30, &average, true, false}, // many sessions, but only four people
		{5, 3, 4, &average, false, false},  // the average needs five ratings
		{5, 3, 5, &average, false, true},
		{12, 40, 0, nil, false, false},
	} {
		f := NewSponsorFigures(tc.people, tc.sessions, tc.ratings, tc.average)
		if f.Hidden() != tc.hidden || (f.AverageRating != nil) != tc.averageShown {
			t.Fatalf("%+v: %+v", tc, f)
		}
		if tc.hidden && (f.ActiveUsers != nil || f.SessionsHeld != nil || f.AverageRating != nil) {
			t.Fatalf("hidden figures leak: %+v", f)
		}
		if !tc.hidden && (*f.ActiveUsers != tc.people || *f.SessionsHeld != tc.sessions) {
			t.Fatalf("%+v: %+v", tc, f)
		}
	}
	shown := NewSponsorFigures(5, 3, 5, &average)
	average = 1 // the figures keep their own copy
	if *shown.AverageRating != 4.25 {
		t.Fatal(*shown.AverageRating)
	}
}

func TestSemesterReportableAfterSevenDays(t *testing.T) {
	end := time.Date(2027, 2, 1, 0, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		now  time.Time
		want bool
	}{
		{end.Add(-time.Hour), false},
		{end, false},
		{end.Add(7*24*time.Hour - time.Microsecond), false},
		{end.Add(7 * 24 * time.Hour), true},
		{end.AddDate(1, 0, 0), true},
	} {
		if got := SemesterReportable(end, tc.now); got != tc.want {
			t.Fatal(tc.now, got)
		}
	}
}

func TestSponsorReportCSV(t *testing.T) {
	people, sessions, average := int64(12), int64(40), 4.5
	report := SponsorReport{
		ID: "11111111-1111-1111-1111-111111111111", SponsorName: "=HYPERLINK(\"x\")", FacultyName: "Faculty of Science, Technology and Medicine",
		SemesterName: "Winter 2026", PeriodStart: "2026-09-14", PeriodEnd: "2027-02-07",
		CreatedAt:      time.Date(2027, 2, 20, 10, 0, 0, 0, time.FixedZone("CET", 3600)),
		SponsorFigures: SponsorFigures{ActiveUsers: &people, SessionsHeld: &sessions, AverageRating: &average},
	}
	got := string(SponsorReportCSV(report))
	want := "sponsor,faculty,semester,period_start,period_end,created_at,active_users,sessions_held,average_rating,note\r\n" +
		"\"'=HYPERLINK(\"\"x\"\")\",\"Faculty of Science, Technology and Medicine\",Winter 2026,2026-09-14,2027-02-07,2027-02-20T09:00:00Z,12,40,4.50,\r\n"
	if got != want {
		t.Fatalf("%q", got)
	}
	if strings.Contains(got, report.ID) {
		t.Fatal("the export contains an identifier")
	}
	report.SponsorFigures = SponsorFigures{}
	if got := string(SponsorReportCSV(report)); !strings.HasSuffix(got, ",,,,\"Fewer than 5 people took part, so the figures are hidden.\"\r\n") {
		t.Fatalf("%q", got)
	}
	report.SponsorFigures = SponsorFigures{ActiveUsers: &people, SessionsHeld: &sessions}
	if got := string(SponsorReportCSV(report)); !strings.HasSuffix(got, ",12,40,,\"Fewer than 5 ratings, so the average rating is hidden.\"\r\n") {
		t.Fatalf("%q", got)
	}
}
