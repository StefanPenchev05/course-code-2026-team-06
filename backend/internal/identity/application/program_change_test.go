package application

import (
	"context"
	"errors"
	"testing"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

type unreachableProgramChangeRepository struct{}

func (unreachableProgramChangeRepository) InProgramChange(context.Context, func(ProgramChangeTransaction) error) error {
	panic("invalid enrollment record reached persistent storage")
}

func TestRejectInvalidProgramChangeBeforeTransaction(t *testing.T) {
	const student = "00000000-0000-0000-0000-000000000001"
	const from = "00000000-0000-0000-0000-000000000002"
	const to = "00000000-0000-0000-0000-000000000003"
	for _, change := range []ProgramChange{
		{StudentID: "", ExpectedProgram: from, NewProgram: to, RecordReference: "change/1"},
		{StudentID: student, ExpectedProgram: from, NewProgram: from, RecordReference: "change/1"},
		{StudentID: student, ExpectedProgram: from, NewProgram: to, RecordReference: "private free text"},
	} {
		if err := ApplyVerifiedProgramChange(context.Background(), unreachableProgramChangeRepository{}, change); !errors.Is(err, domain.ErrInvalid) {
			t.Fatal(err)
		}
	}
}
