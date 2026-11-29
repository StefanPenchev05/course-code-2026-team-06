package application

import (
	"context"
	"errors"
	"regexp"
	"strings"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

type ProgramChange struct {
	StudentID       string `json:"student_id"`
	ExpectedProgram string `json:"expected_program_id"`
	NewProgram      string `json:"new_program_id"`
	RecordReference string `json:"record_reference"`
}

type ProgramChangeTransaction interface {
	Student(context.Context, string) (domain.Principal, error)
	ProgramFaculty(context.Context, string) (string, error)
	RecordedChange(context.Context, string, string) (from, to string, err error)
	UpdateProgram(context.Context, ProgramChange) error
	RevalidateTutor(context.Context, string) error
	RecordChange(context.Context, ProgramChange) error
}

type ProgramChangeRepository interface {
	InProgramChange(context.Context, func(ProgramChangeTransaction) error) error
}

var programRecordReference = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$`)

// ApplyVerifiedProgramChange belongs to the offline enrollment operator.
// Its input is a verified university change record, never an HTTP request.
func ApplyVerifiedProgramChange(ctx context.Context, repo ProgramChangeRepository, change ProgramChange) error {
	change.StudentID = strings.ToLower(change.StudentID)
	change.ExpectedProgram = strings.ToLower(change.ExpectedProgram)
	change.NewProgram = strings.ToLower(change.NewProgram)
	if !uuid.MatchString(change.StudentID) || !uuid.MatchString(change.ExpectedProgram) ||
		!uuid.MatchString(change.NewProgram) || change.ExpectedProgram == change.NewProgram ||
		!programRecordReference.MatchString(change.RecordReference) {
		return domain.ErrInvalid
	}

	return repo.InProgramChange(ctx, func(tx ProgramChangeTransaction) error {
		student, err := tx.Student(ctx, change.StudentID)
		if err != nil {
			return err
		}
		if !student.VerifiedStudent() {
			return domain.ErrForbidden
		}
		from, to, err := tx.RecordedChange(ctx, change.StudentID, change.RecordReference)
		if err == nil {
			if from == change.ExpectedProgram && to == change.NewProgram {
				return nil
			}
			return domain.ErrConflict
		}
		if !errors.Is(err, domain.ErrNotFound) {
			return err
		}
		if student.ProgramID != change.ExpectedProgram {
			return domain.ErrConflict
		}
		oldFaculty, err := tx.ProgramFaculty(ctx, change.ExpectedProgram)
		if err != nil {
			return err
		}
		newFaculty, err := tx.ProgramFaculty(ctx, change.NewProgram)
		if err != nil {
			return err
		}
		// A transfer can reassign administrative authority and requires the
		// university's cross-faculty approval procedure (#74).
		if oldFaculty != newFaculty {
			return domain.ErrForbidden
		}
		if err := tx.UpdateProgram(ctx, change); err != nil {
			return err
		}
		if err := tx.RevalidateTutor(ctx, change.StudentID); err != nil {
			return err
		}
		return tx.RecordChange(ctx, change)
	})
}
