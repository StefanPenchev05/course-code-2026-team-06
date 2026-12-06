package application

import (
	"context"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/feedback/domain"
)

// MonitoringQueries derives activity in the caller's snapshot, using stored
// session faculty, including sessions of tutors who subsequently moved away.
type MonitoringQueries interface {
	TutorStatistics(context.Context, string, []string) (map[string]domain.Statistics, error)
	FacultyStatistics(context.Context, string) (domain.Statistics, error)
}

// SemesterActivityQueries counts one faculty's activity in one semester in the
// caller's transaction, using the faculty and semester stored on each session.
// Sponsor reports use it (FR21, D17); they hide small groups before showing it.
type SemesterActivityQueries interface {
	SemesterActivity(ctx context.Context, faculty, semester string) (domain.SemesterActivity, error)
}
