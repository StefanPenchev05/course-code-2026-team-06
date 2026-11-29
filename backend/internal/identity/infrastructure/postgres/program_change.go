package postgres

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
)

type ProgramChanges struct {
	repo       *Repository
	revalidate func(context.Context, pgx.Tx, string) error
}

func NewProgramChanges(repo *Repository, revalidate func(context.Context, pgx.Tx, string) error) *ProgramChanges {
	return &ProgramChanges{repo: repo, revalidate: revalidate}
}

func (r *ProgramChanges) InProgramChange(ctx context.Context, apply func(application.ProgramChangeTransaction) error) error {
	_, err := txValue(ctx, r.repo.db, func(tx pgx.Tx) (struct{}, error) {
		return struct{}{}, apply(programChangeTx{tx: tx, revalidate: r.revalidate})
	})
	return err
}

type programChangeTx struct {
	tx         pgx.Tx
	revalidate func(context.Context, pgx.Tx, string) error
}

func (r programChangeTx) Student(ctx context.Context, id string) (domain.Principal, error) {
	return LockStudent(ctx, r.tx, id)
}

func (r programChangeTx) ProgramFaculty(ctx context.Context, program string) (string, error) {
	return programFaculty(ctx, r.tx, program)
}

func (r programChangeTx) RecordedChange(ctx context.Context, student, reference string) (from, to string, err error) {
	err = r.tx.QueryRow(ctx, `SELECT from_program_id::text,to_program_id::text
		FROM student_program_history WHERE student_id=$1 AND record_reference=$2`, student, reference).Scan(&from, &to)
	if errors.Is(err, pgx.ErrNoRows) {
		err = domain.ErrNotFound
	}
	return from, to, err
}

func (r programChangeTx) UpdateProgram(ctx context.Context, change application.ProgramChange) error {
	tag, err := r.tx.Exec(ctx, `UPDATE students SET program_id=$1 WHERE user_id=$2 AND program_id=$3`,
		change.NewProgram, change.StudentID, change.ExpectedProgram)
	if err == nil && tag.RowsAffected() != 1 {
		return domain.ErrConflict
	}
	return err
}

func (r programChangeTx) RevalidateTutor(ctx context.Context, student string) error {
	return r.revalidate(ctx, r.tx, student)
}

func (r programChangeTx) RecordChange(ctx context.Context, change application.ProgramChange) error {
	_, err := r.tx.Exec(ctx, `INSERT INTO student_program_history
		(student_id,from_program_id,to_program_id,record_reference) VALUES ($1,$2,$3,$4)`,
		change.StudentID, change.ExpectedProgram, change.NewProgram, change.RecordReference)
	return err
}
