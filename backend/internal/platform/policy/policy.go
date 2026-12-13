// Package policy holds every business-rule number of Tutti in one place (D19).
//
// The domain rules read these values, GET /api/v1/public/policy publishes them
// to the browser, and PostgreSQL checks the same numbers as the last line of
// defence. The API and the worker refuse to start when the database disagrees,
// and an integration test fails if a database check differs.
//
// The numbers are fixed by the requirements, so they are not runtime
// configuration: to change one, change it here, add a migration for the
// database checks, and update the requirement that names it.
package policy

import (
	"errors"
	"fmt"
	"time"
)

// Booking holds the rules for requesting, answering and cancelling sessions.
type Booking struct {
	// MinNotice: a session must be requested at least this long before its start (FR6).
	MinNotice time.Duration
	// With up to UrgentNoticeMax of notice, the tutor must answer within
	// UrgentAnswerTime and at least UrgentStartBuffer before the start.
	UrgentNoticeMax   time.Duration
	UrgentAnswerTime  time.Duration
	UrgentStartBuffer time.Duration
	// Otherwise within StandardAnswerTime and at least StandardStartBuffer before the start (FR6).
	StandardAnswerTime  time.Duration
	StandardStartBuffer time.Duration
	// LateCancellation: cancelling closer than this to the start is late (FR8).
	LateCancellation time.Duration
	// IntroductionMinutes are the lengths of an introduction session; SessionMinutes of every other purpose (FR4).
	IntroductionMinutes [1]int
	SessionMinutes      [3]int
	// StartGrid: sessions start on this grid, on the hour and the half hour
	// (Deliverable 1 assumption, decision D22). Lengths are multiples of it.
	StartGrid time.Duration
}

// Attendance holds the no-show and discipline rules (FR18, D06).
type Attendance struct {
	// NoShowReportWindow: a no-show can be reported from the scheduled end until this long after it.
	NoShowReportWindow time.Duration
	// FlagViolations: this many confirmed violations in one semester flag a user.
	FlagViolations int
}

// Tutoring holds the qualification rule (FR11): grades out of 20, written with two whole digits.
type Tutoring struct {
	MinGrade int
	MaxGrade int
}

// Feedback holds the rating scale (FR9).
type Feedback struct {
	MinRating int
	MaxRating int
}

// Reminders holds the reminder rule (FR20, D16).
type Reminders struct {
	Lead time.Duration
}

// Sponsors holds the sponsor report rules (FR21, D17).
type Sponsors struct {
	// MinimumGroup: figures are shown only for at least this many people, and an average only with this many ratings.
	MinimumGroup int
	// ReportDelay: a semester can be reported this long after its end.
	ReportDelay time.Duration
}

// Policy is the complete set of business-rule numbers.
type Policy struct {
	Booking    Booking
	Attendance Attendance
	Tutoring   Tutoring
	Feedback   Feedback
	Reminders  Reminders
	Sponsors   Sponsors
}

// current is never modified; Current returns a copy (all fields are values).
var current = Policy{
	Booking: Booking{
		MinNotice:           3 * time.Hour,
		UrgentNoticeMax:     25 * time.Hour,
		UrgentAnswerTime:    time.Hour,
		UrgentStartBuffer:   2 * time.Hour,
		StandardAnswerTime:  48 * time.Hour,
		StandardStartBuffer: 24 * time.Hour,
		LateCancellation:    24 * time.Hour,
		IntroductionMinutes: [1]int{30},
		SessionMinutes:      [3]int{60, 90, 120},
		StartGrid:           30 * time.Minute,
	},
	Attendance: Attendance{NoShowReportWindow: 168 * time.Hour, FlagViolations: 2},
	Tutoring:   Tutoring{MinGrade: 15, MaxGrade: 20},
	Feedback:   Feedback{MinRating: 1, MaxRating: 5},
	Reminders:  Reminders{Lead: 24 * time.Hour},
	Sponsors:   Sponsors{MinimumGroup: 5, ReportDelay: 7 * 24 * time.Hour},
}

// Current returns the policy in force.
func Current() Policy { return current }

// Validate checks that the numbers make sense together. The API and the
// worker call it at startup.
func (p Policy) Validate() error {
	var problems []error
	hours := map[string]time.Duration{
		"booking minimum notice": p.Booking.MinNotice, "urgent notice limit": p.Booking.UrgentNoticeMax,
		"urgent answer time": p.Booking.UrgentAnswerTime, "urgent start buffer": p.Booking.UrgentStartBuffer,
		"standard answer time": p.Booking.StandardAnswerTime, "standard start buffer": p.Booking.StandardStartBuffer,
		"late cancellation limit": p.Booking.LateCancellation, "no-show report window": p.Attendance.NoShowReportWindow,
		"reminder lead": p.Reminders.Lead,
	}
	for name, d := range hours {
		if d <= 0 || d%time.Hour != 0 {
			problems = append(problems, fmt.Errorf("%s must be a positive whole number of hours", name))
		}
	}
	b := p.Booking
	if b.UrgentStartBuffer >= b.MinNotice || b.MinNotice > b.UrgentNoticeMax || b.StandardStartBuffer >= b.UrgentNoticeMax {
		problems = append(problems, errors.New("a request must always leave time to answer before the start"))
	}
	if p.Sponsors.ReportDelay <= 0 || p.Sponsors.ReportDelay%(24*time.Hour) != 0 {
		problems = append(problems, errors.New("sponsor report delay must be a positive whole number of days"))
	}
	grid := int(b.StartGrid / time.Minute)
	if b.StartGrid <= 0 || b.StartGrid%time.Minute != 0 || time.Hour%b.StartGrid != 0 {
		problems = append(problems, errors.New("the start grid must be a whole number of minutes that divides an hour"))
		grid = 30
	}
	for _, m := range append(b.IntroductionMinutes[:], b.SessionMinutes[:]...) {
		if m <= 0 || m%grid != 0 {
			problems = append(problems, fmt.Errorf("session lengths must be positive multiples of %d minutes, the start grid", grid))
			break
		}
	}
	if p.Attendance.FlagViolations < 1 || p.Sponsors.MinimumGroup < 1 ||
		p.Tutoring.MinGrade < 10 || p.Tutoring.MinGrade > p.Tutoring.MaxGrade || p.Tutoring.MaxGrade > 20 ||
		p.Feedback.MinRating < 1 || p.Feedback.MinRating >= p.Feedback.MaxRating {
		problems = append(problems, errors.New("counts and ranges must be positive and ordered"))
	}
	return errors.Join(problems...)
}

// AllowedMinutes returns the session lengths of a purpose: introductions have
// their own lengths, every other purpose shares SessionMinutes.
func (b Booking) AllowedMinutes(introduction bool) []int {
	if introduction {
		return append([]int(nil), b.IntroductionMinutes[:]...)
	}
	return append([]int(nil), b.SessionMinutes[:]...)
}

// OnStartGrid reports whether a session may start at t: on the start grid
// (every 30 minutes, on the hour and the half hour) with no seconds. The grid
// is counted in UTC, so it is the same in every time zone with a whole-hour or
// half-hour offset, such as Luxembourg's.
func (b Booking) OnStartGrid(t time.Time) bool {
	return b.StartGrid > 0 && t.Truncate(b.StartGrid).Equal(t)
}

// HoursText is "1 hour", "3 hours" or "7 days" for messages.
func HoursText(d time.Duration) string {
	hours := int(d / time.Hour)
	switch {
	case hours%24 == 0 && hours >= 48:
		return fmt.Sprintf("%d days", hours/24)
	case hours == 1:
		return "1 hour"
	}
	return fmt.Sprintf("%d hours", hours)
}
