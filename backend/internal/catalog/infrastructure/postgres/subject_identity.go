package postgres

import (
	"context"
	"errors"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/domain"
	"github.com/jackc/pgx/v5"
)

// SubjectForProgram resolves the exact catalog key and checks whether a name-only
// transcript row could refer to a different subject in the applicant's program.
func (r *Repository) SubjectForProgram(ctx context.Context, program, id string) (domain.SubjectIdentity, error) {
	var s domain.SubjectIdentity
	err := r.db.QueryRow(ctx, `SELECT s.id::text,s.code,s.name, EXISTS (
   SELECT FROM subjects other JOIN program_subjects m ON m.subject_id=other.id
   WHERE m.program_id=ps.program_id AND other.id<>s.id
     AND lower(normalize(regexp_replace(trim(other.name),'[[:space:]]+',' ','g'))) =
         lower(normalize(regexp_replace(trim(s.name),'[[:space:]]+',' ','g'))))
   FROM subjects s JOIN program_subjects ps ON ps.subject_id=s.id WHERE ps.program_id=$1 AND s.id=$2`, program, id).
		Scan(&s.ID, &s.Code, &s.Name, &s.AmbiguousName)
	if errors.Is(err, pgx.ErrNoRows) {
		err = domain.ErrSubjectNotFound
	}
	return s, err
}
