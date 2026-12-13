package domain

import (
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
)

var (
	ErrBookingInvalid = errors.New("invalid booking")
	ErrBookingOverlap = errors.New("a participant already has a reservation in this interval")
	ErrBookingState   = errors.New("session cannot make this transition")
	ErrRequestExpired = errors.New("the session request has expired")
	// ErrSessionStarted is a state error, so callers that map ErrBookingState
	// to a conflict keep working.
	ErrSessionStarted = fmt.Errorf("%w: the session has already started", ErrBookingState)
)

type Status string

const (
	Requested Status = "REQUESTED"
	Accepted  Status = "ACCEPTED"
	Declined  Status = "DECLINED"
	Expired   Status = "EXPIRED"
	Cancelled Status = "CANCELLED"
	Completed Status = "COMPLETED"
	NoShow    Status = "NO_SHOW"
)

func (s Status) Valid() bool {
	switch s {
	case Requested, Accepted, Declined, Expired, Cancelled, Completed, NoShow:
		return true
	default:
		return false
	}
}

type Purpose string

const Introduction Purpose = "INTRODUCTION"

// Allows checks the session length against the policy (FR4, D19): an
// introduction has its own lengths, every other purpose shares the rest.
func (p Purpose) Allows(minutes int) bool {
	switch p {
	case Introduction, "HOMEWORK", "EXAM_PREPARATION", "COURSE_REVIEW", "OTHER":
		return slices.Contains(policy.Current().Booking.AllowedMinutes(p == Introduction), minutes)
	default:
		return false
	}
}

type Request struct {
	OfferingID  string    `json:"offering_id"`
	SlotID      string    `json:"availability_slot_id"`
	StartsAt    time.Time `json:"starts_at"`
	Minutes     int       `json:"duration_minutes"`
	Mode        Mode      `json:"mode"`
	Purpose     Purpose   `json:"purpose"`
	Description string    `json:"description"`
}

func (r Request) Validate() error {
	if r.StartsAt.IsZero() || r.StartsAt.Nanosecond()%1000 != 0 || (r.Mode != Online && r.Mode != Onsite) ||
		!r.Purpose.Allows(r.Minutes) || !validBookingText(strings.TrimSpace(r.Description), 4000) {
		return fmt.Errorf("%w: provide a timestamp, allowed mode and purpose, valid duration, and non-empty description", ErrBookingInvalid)
	}
	// Start times follow the 30-minute grid of Deliverable 1 (D22). The booking
	// form offers only these times; this check makes the server agree.
	if b := policy.Current().Booking; !b.OnStartGrid(r.StartsAt) {
		return fmt.Errorf("%w: sessions start every %d minutes, for example at 10:00 or 10:30", ErrBookingInvalid, int(b.StartGrid/time.Minute))
	}
	return nil
}

func (r Request) End() time.Time { return r.StartsAt.Add(time.Duration(r.Minutes) * time.Minute) }

func (r Request) Fits(w Window) bool {
	return !r.StartsAt.Before(w.StartsAt) && !r.End().After(w.EndsAt) && (w.Mode == Both || w.Mode == r.Mode)
}

// Expiration is the answer deadline of a request (FR6). The numbers come from
// the policy (D19); the database checks the same formula.
func Expiration(requestedAt, startsAt time.Time) (time.Time, error) {
	b := policy.Current().Booking
	notice := startsAt.Sub(requestedAt)
	if notice < b.MinNotice {
		return time.Time{}, fmt.Errorf("%w: booking requires at least %s of notice", ErrBookingInvalid, policy.HoursText(b.MinNotice))
	}
	if notice <= b.UrgentNoticeMax {
		return earlier(requestedAt.Add(b.UrgentAnswerTime), startsAt.Add(-b.UrgentStartBuffer)), nil
	}
	return earlier(requestedAt.Add(b.StandardAnswerTime), startsAt.Add(-b.StandardStartBuffer)), nil
}

func earlier(a, b time.Time) time.Time {
	if a.Before(b) {
		return a
	}
	return b
}

// LateCancellation: cancelling closer to the start than the policy's limit is late (FR8).
func LateCancellation(now, start time.Time) bool {
	return start.Sub(now) < policy.Current().Booking.LateCancellation
}

// CancellationClosed reports whether the scheduled start has passed. The start
// instant itself still allows cancelling, matching suspension's starts_at >= at.
func CancellationClosed(now, start time.Time) bool { return now.After(start) }

type Session struct {
	FacultyID          string     `json:"-"`
	CompletedAt        *time.Time `json:"completed_at,omitempty"`
	CompletedBy        string     `json:"completed_by_tutor_id,omitempty"`
	ID                 string     `json:"id"`
	StudentID          string     `json:"student_id"`
	TutorID            string     `json:"tutor_id"`
	SubjectID          string     `json:"subject_id"`
	SubjectName        string     `json:"subject_name"`
	OfferingID         string     `json:"offering_id"`
	SlotID             string     `json:"availability_slot_id,omitempty"`
	SemesterID         string     `json:"semester_id"`
	StartsAt           time.Time  `json:"starts_at"`
	EndsAt             time.Time  `json:"ends_at"`
	Minutes            int        `json:"duration_minutes"`
	Mode               Mode       `json:"mode"`
	Purpose            Purpose    `json:"purpose"`
	Description        string     `json:"description"`
	Status             Status     `json:"status"`
	RequestedAt        time.Time  `json:"requested_at"`
	ExpiresAt          time.Time  `json:"expires_at"`
	RespondedAt        *time.Time `json:"responded_at,omitempty"`
	DeclineReason      string     `json:"decline_reason,omitempty"`
	MeetingLink        string     `json:"meeting_link,omitempty"`
	MeetingRoom        string     `json:"meeting_room,omitempty"`
	CancelledAt        *time.Time `json:"cancelled_at,omitempty"`
	CancelledBy        string     `json:"cancelled_by_user_id,omitempty"`
	CancellationReason string     `json:"cancellation_reason,omitempty"`
	Late               bool       `json:"is_late_cancellation"`
	ViewerRole         string     `json:"viewer_role,omitempty"`
}

func (s *Session) SetViewer(user string) {
	if s.StudentID == user {
		s.ViewerRole = "STUDENT"
	}
	if s.TutorID == user {
		s.ViewerRole = "TUTOR"
	}
}

func (s Session) Transition(to Status, now time.Time) error {
	switch to {
	case Completed:
		if s.Status != Accepted || now.Before(s.EndsAt) {
			return ErrBookingState
		}
	case NoShow:
		if (s.Status != Accepted && s.Status != Completed) || now.Before(s.EndsAt) {
			return ErrBookingState
		}
	case Accepted, Declined:
		if s.Status != Requested {
			return ErrBookingState
		}
		if !now.Before(s.ExpiresAt) {
			return ErrRequestExpired
		}
	case Expired:
		if s.Status != Requested || now.Before(s.ExpiresAt) {
			return ErrBookingState
		}
	case Cancelled:
		if s.Status != Requested && s.Status != Accepted {
			return ErrBookingState
		}
		// D14: cancelling is possible up to the scheduled start, for participants,
		// coordinators and suspensions alike. Afterwards the session is completed,
		// stays accepted or becomes a no-show, so it cannot escape a no-show report.
		if CancellationClosed(now, s.StartsAt) {
			return ErrSessionStarted
		}
	default:
		return ErrBookingState
	}
	return nil
}

type Meeting struct {
	Link string `json:"meeting_link"`
	Room string `json:"meeting_room"`
}

func (m Meeting) Validate(mode Mode) error {
	switch mode {
	case Online:
		u, err := url.Parse(m.Link)
		if !validBookingText(m.Link, 2048) || strings.ContainsAny(m.Link, " \t\r\n") || err != nil ||
			(u.Scheme != "https" && u.Scheme != "http") || u.Hostname() == "" || u.User != nil || m.Room != "" {
			return fmt.Errorf("%w: provide an HTTP or HTTPS meeting URL for an online session", ErrBookingInvalid)
		}
	case Onsite:
		if !validBookingText(m.Room, 500) || m.Link != "" {
			return fmt.Errorf("%w: provide a room or location for an onsite session", ErrBookingInvalid)
		}
	default:
		return ErrBookingInvalid
	}
	return nil
}

func Reason(input string) (string, error) {
	reason := strings.TrimSpace(input)
	if !validBookingText(reason, 2000) {
		return "", fmt.Errorf("%w: provide a reason of 1–2000 bytes", ErrBookingInvalid)
	}
	return reason, nil
}

func validBookingText(s string, max int) bool {
	return s != "" && len(s) <= max && utf8.ValidString(s) && !strings.ContainsRune(s, 0)
}
