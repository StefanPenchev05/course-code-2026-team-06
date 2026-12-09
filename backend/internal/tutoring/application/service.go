package application

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/application"
	catalogdomain "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/domain"
	feedback "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/feedback/application"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/domain"
)

type Submission struct {
	Document    []byte
	Evidence    domain.Evidence
	SubjectID   string
	Grade       domain.Grade
	Description string
}

type ReviewRecord struct {
	Result                                                 domain.TranscriptResult
	VerificationNote                                       string
	VerifiedGrade                                          string
	ID, StudentID, SubjectID, QualificationID, Description string
	Status                                                 domain.Status
	Grade                                                  domain.Grade
}

type Transaction interface {
	EligibilityTransaction
	CoordinatorFaculty(context.Context, string) (string, error)
	ActiveOffering(ctx context.Context, student, subject string) (bool, error)
	CreateApplication(ctx context.Context, student, faculty string, input Submission) (string, error)
	ReviewRecord(ctx context.Context, id, faculty string, lock bool) (ReviewRecord, error)
	Decide(ctx context.Context, record ReviewRecord, reviewer string, status domain.Status, reason string) error
}

type Repository interface {
	Download(context.Context, string, string) ([]byte, error)
	InTransaction(context.Context, func(Transaction) error) error
	Applications(ctx context.Context, actor string, coordinator bool, status domain.Status, page domain.Page) ([]domain.Application, error)
	OwnApplication(ctx context.Context, actor, id string) (domain.Application, error)
	ReviewDetail(ctx context.Context, actor, id string) (domain.ReviewDetail, error)
	Profile(ctx context.Context, tutor string, own bool) (domain.Profile, error)
	Search(ctx context.Context, actor string, filters domain.Search) ([]domain.Match, error)
	ApprovedOffering(ctx context.Context, tutor, subject string) (domain.Offering, error)
}

// OfferingEligibility supplies Scheduling with the current approved entitlement.
type OfferingEligibility interface {
	GetApprovedOffering(ctx context.Context, tutorID, subjectID string) (domain.Offering, error)
}

type Service struct {
	subjects  SubjectResolver
	extractor TranscriptExtractor
	repo      Repository
	catalog   catalog.AcademicCatalog
	ratings   feedback.TutorRatings
}

func New(repo Repository, catalog catalog.AcademicCatalog, ratings feedback.TutorRatings) *Service {
	return &Service{repo: repo, catalog: catalog, ratings: ratings}
}

var uuid = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func validText(s string, max int) bool {
	return s != "" && len(s) <= max && utf8.ValidString(s) && !strings.ContainsRune(s, 0)
}

func validPage(p domain.Page) bool {
	return p.Limit >= 1 && p.Limit <= 100 && p.Offset >= 0 && p.Offset <= 100000
}

func subjectEligible(ctx context.Context, reader catalog.AcademicCatalog, program, subject string) error {
	ok, err := reader.SubjectBelongsToProgram(ctx, program, subject)
	if err != nil {
		return err
	}
	if !ok {
		return domain.ErrIneligibleSubject
	}
	return nil
}

func (s *Service) Apply(ctx context.Context, actor identity.Principal, input Submission) (string, error) {
	id, _, err := s.Submit(ctx, actor, input)
	return id, err
}

func (s *Service) Submit(ctx context.Context, actor identity.Principal, input Submission) (string, *domain.Evidence, error) {
	if !actor.VerifiedStudent() {
		return "", nil, domain.ErrForbidden
	}
	input.Description = strings.TrimSpace(input.Description)
	if !uuid.MatchString(input.SubjectID) || !input.Grade.Valid() || !validText(input.Description, 4000) {
		return "", nil, fmt.Errorf("%w: subject, grade and a description of 1–4000 bytes are required", domain.ErrInvalid)
	}
	if err := domain.ValidatePDF(input.Document); err != nil {
		return "", nil, err
	}
	if s.extractor == nil {
		return "", nil, domain.ErrTranscriptUnavailable
	}
	subj, err := s.subjects.SubjectForProgram(ctx, actor.ProgramID, input.SubjectID)
	if errors.Is(err, catalogdomain.ErrSubjectNotFound) {
		return "", nil, domain.ErrIneligibleSubject
	}
	if err != nil {
		return "", nil, err
	}
	received := time.Now().UTC()
	reading, err := s.extractor.Extract(ctx, input.Document, subj)
	if err != nil {
		return "", nil, err
	}
	processed := time.Now().UTC()
	input.Evidence = domain.Evidence{UploadedAt: &received, ProcessedAt: &processed, Result: reading.Compare(input.Grade), Available: true, Size: len(input.Document)}
	if reading.Grade != nil {
		value := reading.Grade.String()
		input.Evidence.Grade = &value
	}
	var id string
	err = s.repo.InTransaction(ctx, func(tx Transaction) error {
		student, err := tx.Student(ctx, actor.ID)
		if err != nil {
			return err
		}
		if !student.VerifiedStudent() {
			return domain.ErrForbidden
		}
		// Name-only extraction was resolved in this program. A transfer during parsing
		// requires a fresh upload against the applicant's current subject catalog.
		if student.ProgramID != actor.ProgramID {
			return domain.ErrConflict
		}
		reader := tx.Catalog()
		faculty, err := reader.GetProgramFaculty(ctx, student.ProgramID)
		if err != nil {
			return err
		}
		if err := subjectEligible(ctx, reader, student.ProgramID, input.SubjectID); err != nil {
			return err
		}
		active, err := tx.ActiveOffering(ctx, actor.ID, input.SubjectID)
		if err != nil {
			return err
		}
		if active {
			return domain.ErrConflict
		}
		id, err = tx.CreateApplication(ctx, actor.ID, faculty, input)
		return err
	})
	if err != nil {
		return "", nil, err
	}
	return id, &input.Evidence, nil
}

func (s *Service) Review(ctx context.Context, actor identity.Principal, id string, status domain.Status, reason string) error {
	return s.ReviewGrade(ctx, actor, id, status, reason, "")
}

func (s *Service) ReviewGrade(ctx context.Context, actor identity.Principal, id string, status domain.Status, reason, verifiedGrade string) error {
	if !actor.Coordinator() {
		return domain.ErrForbidden
	}
	reason = strings.TrimSpace(reason)
	if !uuid.MatchString(id) || (status != domain.Approved && status != domain.Rejected) {
		return domain.ErrInvalid
	}
	note := ""
	if status == domain.Approved {
		note = reason
		reason = ""
		if note != "" && !validText(note, 2000) {
			return domain.ErrInvalid
		}
	}
	if status == domain.Rejected && !validText(reason, 2000) {
		return fmt.Errorf("%w: rejection reason of 1–2000 bytes is required", domain.ErrInvalid)
	}
	return s.repo.InTransaction(ctx, func(tx Transaction) error {
		faculty, err := tx.CoordinatorFaculty(ctx, actor.ID)
		if err != nil {
			return err
		}
		app, err := tx.ReviewRecord(ctx, id, faculty, false)
		if err != nil {
			return err
		}
		if app.Status != domain.Pending {
			return domain.ErrConflict
		}
		// Acquire student before application, in the same order as submissions.
		student, err := tx.Student(ctx, app.StudentID)
		if err != nil {
			return err
		}
		app, err = tx.ReviewRecord(ctx, id, faculty, true)
		if err != nil {
			return err
		}
		if app.Status != domain.Pending {
			return domain.ErrConflict
		}
		if app.Result != "" && s.extractor == nil {
			return domain.ErrTranscriptUnavailable
		}
		if status == domain.Approved && app.Result != "" {
			if app.Result != domain.TranscriptMatch && note == "" {
				return fmt.Errorf("%w: a verification note is required", domain.ErrInvalid)
			}
			app.VerificationNote = note
			app.VerifiedGrade = app.Grade.String()
			if verifiedGrade != "" {
				g, err := domain.ParseGrade(verifiedGrade)
				if err != nil {
					return err
				}
				app.VerifiedGrade = g.String()
			}
		}
		if status == domain.Approved {
			if !student.VerifiedStudent() || !app.Grade.Valid() {
				return domain.ErrConflict
			}
			reader := tx.Catalog()
			current, err := reader.GetProgramFaculty(ctx, student.ProgramID)
			if err != nil {
				return err
			}
			if current != faculty {
				return domain.ErrConflict
			}
			if err := subjectEligible(ctx, reader, student.ProgramID, app.SubjectID); err != nil {
				return err
			}
		}
		return tx.Decide(ctx, app, actor.ID, status, reason)
	})
}

func (s *Service) MyApplications(ctx context.Context, actor identity.Principal, p domain.Page) ([]domain.Application, error) {
	if !actor.Active() || !actor.Student {
		return nil, domain.ErrForbidden
	}
	if !validPage(p) {
		return nil, domain.ErrInvalid
	}
	p.Limit++
	return s.repo.Applications(ctx, actor.ID, false, "", p)
}

func (s *Service) CoordinatorApplications(ctx context.Context, actor identity.Principal, status domain.Status, p domain.Page) ([]domain.Application, error) {
	if !actor.Coordinator() {
		return nil, domain.ErrForbidden
	}
	if !status.Valid() || !validPage(p) {
		return nil, domain.ErrInvalid
	}
	p.Limit++
	return s.repo.Applications(ctx, actor.ID, true, status, p)
}

func (s *Service) Application(ctx context.Context, actor identity.Principal, id string) (domain.Application, error) {
	if !actor.Active() || (!actor.Student && !actor.Coordinator()) {
		return domain.Application{}, domain.ErrForbidden
	}
	if !uuid.MatchString(id) {
		return domain.Application{}, domain.ErrInvalid
	}
	// The repository restricts the evidence summary to the owner or the application faculty.
	return s.repo.OwnApplication(ctx, actor.ID, id)
}

func (s *Service) ReviewDetail(ctx context.Context, actor identity.Principal, id string) (domain.ReviewDetail, error) {
	if !actor.Coordinator() {
		return domain.ReviewDetail{}, domain.ErrForbidden
	}
	if !uuid.MatchString(id) {
		return domain.ReviewDetail{}, domain.ErrInvalid
	}
	return s.repo.ReviewDetail(ctx, actor.ID, id)
}

func (s *Service) Profile(ctx context.Context, actor identity.Principal, id string, own bool) (domain.Profile, error) {
	if !actor.VerifiedStudent() {
		return domain.Profile{}, domain.ErrForbidden
	}
	if own {
		id = actor.ID
	}
	if !uuid.MatchString(id) {
		return domain.Profile{}, domain.ErrInvalid
	}
	profile, err := s.repo.Profile(ctx, id, own)
	if err != nil {
		return domain.Profile{}, err
	}
	summaries, err := s.ratings.RatingSummaries(ctx, []string{profile.ID})
	if err != nil {
		return domain.Profile{}, err
	}
	rating := summaries[profile.ID]
	profile.AverageRating, profile.RatingCount = rating.AverageRating, rating.RatingCount
	return profile, nil
}

func (s *Service) Search(ctx context.Context, actor identity.Principal, f domain.Search) ([]domain.Match, error) {
	if !actor.VerifiedStudent() {
		return nil, domain.ErrForbidden
	}
	if !uuid.MatchString(f.SubjectID) || (f.FacultyID != "" && !uuid.MatchString(f.FacultyID)) ||
		(f.ProgramID != "" && !uuid.MatchString(f.ProgramID)) || !validPage(f.Page) ||
		(f.Level != "" && !catalogdomain.DegreeLevel(f.Level).Valid()) {
		return nil, domain.ErrInvalid
	}
	if err := subjectEligible(ctx, s.catalog, actor.ProgramID, f.SubjectID); err != nil {
		return nil, err
	}
	f.Limit++
	matches, err := s.repo.Search(ctx, actor.ID, f)
	if err != nil || len(matches) == 0 {
		return matches, err
	}
	ids := make([]string, len(matches))
	for i, m := range matches {
		ids[i] = m.ID
	}
	summaries, err := s.ratings.RatingSummaries(ctx, ids)
	if err != nil {
		return nil, err
	}
	for i := range matches {
		rating := summaries[matches[i].ID]
		matches[i].AverageRating, matches[i].RatingCount = rating.AverageRating, rating.RatingCount
	}
	return matches, nil
}

func (s *Service) GetApprovedOffering(ctx context.Context, tutor, subject string) (domain.Offering, error) {
	if !uuid.MatchString(tutor) || !uuid.MatchString(subject) {
		return domain.Offering{}, domain.ErrInvalid
	}
	return s.repo.ApprovedOffering(ctx, tutor, subject)
}
