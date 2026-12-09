package application

import (
	"context"
	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/domain"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/domain"
)

type SubjectResolver interface {
	SubjectForProgram(context.Context, string, string) (catalog.SubjectIdentity, error)
}

type TranscriptExtractor interface {
	Extract(context.Context, []byte, catalog.SubjectIdentity) (domain.Reading, error)
}

// EnableSyntheticTranscripts opts this service into deletion on decision.
// Without an approved mode, neither ingestion nor evidence disposal can occur.
func (s *Service) EnableSyntheticTranscripts(e TranscriptExtractor, subjects SubjectResolver) {
	s.extractor = e
	s.subjects = subjects
}

func (s *Service) Download(ctx context.Context, actor identity.Principal, id string) ([]byte, error) {
	if !actor.Coordinator() {
		return nil, domain.ErrForbidden
	}
	if !uuid.MatchString(id) {
		return nil, domain.ErrInvalid
	}
	return s.repo.Download(ctx, actor.ID, id)
}
