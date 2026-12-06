package domain

import (
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
)

var (
	ErrInvalid    = fmt.Errorf("rating must be an integer from %d to %d and comment at most 2000 characters", policy.Current().Feedback.MinRating, policy.Current().Feedback.MaxRating)
	ErrQuery      = errors.New("invalid identifier or pagination")
	ErrForbidden  = errors.New("permission denied")
	ErrNotFound   = errors.New("feedback resource not found")
	ErrConflict   = errors.New("session already has feedback")
	ErrIneligible = errors.New("only currently completed sessions can receive feedback")
)

type Input struct {
	Rating  int    `json:"rating"`
	Comment string `json:"comment"`
}

// Normalize checks the rating against the policy's scale (FR9, D19).
func (i Input) Normalize() (Input, error) {
	scale := policy.Current().Feedback
	if i.Rating < scale.MinRating || i.Rating > scale.MaxRating || !utf8.ValidString(i.Comment) ||
		utf8.RuneCountInString(i.Comment) > 2000 || strings.ContainsRune(i.Comment, 0) {
		return Input{}, ErrInvalid
	}
	i.Comment = strings.TrimSpace(i.Comment)
	return i, nil
}

type Entry struct {
	SessionID     string    `json:"session_id"`
	SessionStatus string    `json:"session_status"`
	SubjectID     string    `json:"subject_id"`
	SubjectName   string    `json:"subject_name"`
	StartsAt      time.Time `json:"starts_at"`
	Rating        int       `json:"rating"`
	Comment       string    `json:"comment,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
}

type TutorRatingSummary struct {
	AverageRating *float64 `json:"average_rating"`
	RatingCount   int64    `json:"rating_count"`
}

type Statistics struct {
	TutorRatingSummary
	CompletedSessions int64   `json:"completed_sessions"`
	HoursTaught       float64 `json:"hours_taught"`
}
