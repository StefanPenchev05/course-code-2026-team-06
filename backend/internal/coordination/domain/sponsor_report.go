package domain

import (
	"bytes"
	"encoding/csv"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
)

// SponsorMinimumGroup is the smallest number of people, and of ratings, whose
// figures a sponsor report shows (FR21, D10, D17). It comes from the policy (D19).
func SponsorMinimumGroup() int64 { return int64(policy.Current().Sponsors.MinimumGroup) }

// SponsorReportDelay is how long after its end a semester can be reported.
// By then late completions and no-show reports (D06) have settled.
func SponsorReportDelay() time.Duration { return policy.Current().Sponsors.ReportDelay }

var (
	ErrSponsorReportChoice   = errors.New("choose a sponsor and a semester that ended at least " + policy.HoursText(SponsorReportDelay()) + " ago")
	ErrSponsorReportExists   = errors.New("a report for this sponsor and semester already exists")
	ErrSponsorReportNotFound = errors.New("sponsor report not found")
)

// SponsorFigures are the published numbers of a report. All of them are nil
// (hidden) when fewer people than the minimum group took part. The average is
// also nil when fewer ratings than the minimum group exist.
type SponsorFigures struct {
	ActiveUsers   *int64   `json:"active_users"`
	SessionsHeld  *int64   `json:"sessions_held"`
	AverageRating *float64 `json:"average_rating"`
}

// NewSponsorFigures applies the minimum group rule to fresh counts.
func NewSponsorFigures(activeUsers, sessionsHeld, ratingCount int64, averageRating *float64) SponsorFigures {
	if activeUsers < SponsorMinimumGroup() {
		return SponsorFigures{}
	}
	figures := SponsorFigures{ActiveUsers: &activeUsers, SessionsHeld: &sessionsHeld}
	if ratingCount >= SponsorMinimumGroup() && averageRating != nil {
		average := *averageRating
		figures.AverageRating = &average
	}
	return figures
}

// Hidden reports whether the minimum group rule hid every figure.
func (f SponsorFigures) Hidden() bool { return f.ActiveUsers == nil }

// SemesterReportable is true once the whole semester ended at least
// SponsorReportDelay before now. A running or just-finished semester cannot be reported.
func SemesterReportable(endsAt, now time.Time) bool {
	return !now.Before(endsAt.Add(SponsorReportDelay()))
}

// Sponsor is a choice in the coordinator's report form. Inactive sponsors are
// no longer acknowledged in the app but can still get a report.
type Sponsor struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	IsActive bool   `json:"is_active"`
}

// PublicSponsor is what everyone sees in the app (FR22): the name only.
type PublicSponsor struct {
	Name string `json:"name"`
}

type ReportableSemester struct {
	ID       string    `json:"id"`
	Name     string    `json:"name"`
	StartsAt time.Time `json:"starts_at"`
	EndsAt   time.Time `json:"ends_at"`
}

type SponsorReportOptions struct {
	Sponsors  []Sponsor            `json:"sponsors"`
	Semesters []ReportableSemester `json:"semesters"`
}

// SponsorReport is a stored snapshot for one sponsor, faculty and semester.
// It names no person and carries no identifier other than its own.
type SponsorReport struct {
	ID           string    `json:"id"`
	SponsorName  string    `json:"sponsor_name"`
	FacultyName  string    `json:"faculty_name"`
	SemesterName string    `json:"semester_name"`
	PeriodStart  string    `json:"period_start"`
	PeriodEnd    string    `json:"period_end"`
	CreatedAt    time.Time `json:"created_at"`
	SponsorFigures
	FiguresHidden bool `json:"figures_hidden"`
}

// SponsorReportCSV renders a report for the sponsor: a header row and one
// data row, without identifiers or names of people. A text cell that a
// spreadsheet would read as a formula gets a leading apostrophe.
func SponsorReportCSV(r SponsorReport) []byte {
	var b bytes.Buffer
	w := csv.NewWriter(&b)
	w.UseCRLF = true
	_ = w.Write([]string{"sponsor", "faculty", "semester", "period_start", "period_end", "created_at",
		"active_users", "sessions_held", "average_rating", "note"})
	_ = w.Write([]string{csvText(r.SponsorName), csvText(r.FacultyName), csvText(r.SemesterName), r.PeriodStart, r.PeriodEnd,
		r.CreatedAt.UTC().Format(time.RFC3339), csvCount(r.ActiveUsers), csvCount(r.SessionsHeld),
		csvAverage(r.AverageRating), SponsorReportNote(r.SponsorFigures)})
	w.Flush()
	return b.Bytes()
}

// SponsorReportNote explains hidden figures in words, naming the minimum group.
func SponsorReportNote(f SponsorFigures) string {
	switch {
	case f.Hidden():
		return fmt.Sprintf("Fewer than %d people took part, so the figures are hidden.", SponsorMinimumGroup())
	case f.AverageRating == nil:
		return fmt.Sprintf("Fewer than %d ratings, so the average rating is hidden.", SponsorMinimumGroup())
	}
	return ""
}

func csvText(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

func csvCount(v *int64) string {
	if v == nil {
		return ""
	}
	return strconv.FormatInt(*v, 10)
}

func csvAverage(v *float64) string {
	if v == nil {
		return ""
	}
	return strconv.FormatFloat(*v, 'f', 2, 64)
}
