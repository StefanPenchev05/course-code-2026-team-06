package integration_test

import (
	"context"
	"errors"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	attendance "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/domain"
	feedback "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/feedback/domain"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
	scheduling "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
	schedulingpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/infrastructure/postgres"
	tutoring "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/domain"
)

// agreementProbe is one row the database must accept or reject exactly as the Go
// rule does. Every probe runs in its own savepoint and is rolled back.
type agreementProbe struct {
	name   string
	sql    string
	args   []any
	wantOK bool
}

const agreementSessionInsert = `INSERT INTO tutoring_sessions (student_id,tutor_id,offering_id,availability_slot_id,policy_id,
	semester_id,faculty_id,starts_at,ends_at,duration_minutes,mode,purpose,description,requested_at,expires_at)
	VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'ONLINE',$11,'Policy probe',$12,$13)`

// agreementStart lies inside the fixture semester and slot (2071-01-01 to 2071-03-01).
var agreementStart = time.Date(2071, 2, 15, 10, 0, 0, 0, time.UTC)

func agreementSession(name string, purpose scheduling.Purpose, minutes int, requested, expires time.Time, wantOK bool) agreementProbe {
	end := agreementStart.Add(time.Duration(minutes) * time.Minute)
	return agreementProbe{name, agreementSessionInsert, []any{fixture(9711), fixture(9712), fixture(9723), fixture(9724), fixture(9725),
		fixture(9704), fixture(9701), agreementStart, end, minutes, string(purpose), requested, expires}, wantOK}
}

// agreementProbes derives every expectation from the Go rules, so a number
// changed in the policy without a migration fails here (D19).
func agreementProbes(p policy.Policy) []agreementProbe {
	var probes []agreementProbe
	b := p.Booking
	expires := func(requested time.Time) time.Time {
		at, err := scheduling.Expiration(requested, agreementStart)
		if err != nil {
			panic(err)
		}
		return at
	}

	// FR6: the minimum notice, and the answer deadline on both sides of the urgent limit.
	tooLate := agreementStart.Add(-b.MinNotice + time.Microsecond)
	_, err := scheduling.Expiration(tooLate, agreementStart)
	urgent := tooLate.Add(b.UrgentAnswerTime)
	if buffer := agreementStart.Add(-b.UrgentStartBuffer); buffer.Before(urgent) {
		urgent = buffer
	}
	probes = append(probes, agreementSession("notice just under the minimum", "HOMEWORK", 60, tooLate, urgent, err == nil))
	for _, notice := range []time.Duration{b.MinNotice, b.UrgentNoticeMax, b.UrgentNoticeMax + time.Microsecond,
		b.StandardAnswerTime + b.StandardStartBuffer, 30 * 24 * time.Hour} {
		requested := agreementStart.Add(-notice)
		at := expires(requested)
		probes = append(probes,
			agreementSession("deadline for notice "+notice.String(), "HOMEWORK", 60, requested, at, true),
			agreementSession("deadline later than the rule, notice "+notice.String(), "HOMEWORK", 60, requested, at.Add(time.Microsecond), false),
			agreementSession("deadline earlier than the rule, notice "+notice.String(), "HOMEWORK", 60, requested, at.Add(-time.Microsecond), false))
	}

	// FR4: every purpose and length the database accepts is one Go allows, and the reverse.
	requested := agreementStart.Add(-3 * 24 * time.Hour)
	for _, purpose := range []scheduling.Purpose{scheduling.Introduction, "HOMEWORK", "EXAM_PREPARATION", "COURSE_REVIEW", "OTHER"} {
		for minutes := 15; minutes <= 150; minutes += 15 {
			probes = append(probes, agreementSession("length "+string(purpose)+" "+strconv.Itoa(minutes)+" min",
				purpose, minutes, requested, expires(requested), purpose.Allows(minutes)))
		}
	}

	// FR11: grades just inside and just outside the range.
	for _, grade := range []tutoring.Grade{tutoring.Grade(p.Tutoring.MinGrade*100 - 1), tutoring.Grade(p.Tutoring.MinGrade * 100),
		tutoring.Grade(p.Tutoring.MaxGrade * 100), tutoring.Grade(p.Tutoring.MaxGrade*100 + 1)} {
		probes = append(probes, agreementProbe{"grade " + grade.String(),
			`INSERT INTO tutor_qualifications (application_id,student_id,subject_id,grade) VALUES ($1,$2,$3,$4::text::numeric)`,
			[]any{fixture(9726), fixture(9712), fixture(9703), grade.String()}, grade.Valid()})
	}

	// FR9: every rating from one below the scale to one above.
	for rating := p.Feedback.MinRating - 1; rating <= p.Feedback.MaxRating+1; rating++ {
		_, err := feedback.Input{Rating: rating}.Normalize()
		probes = append(probes, agreementProbe{"rating " + strconv.Itoa(rating),
			`INSERT INTO feedback (session_id,rating) VALUES ($1,$2)`, []any{fixture(9731), rating}, err == nil})
	}

	// FR18: a no-show report at the edges of the window after the scheduled end.
	end := time.Date(2071, 1, 10, 11, 0, 0, 0, time.UTC)
	session := scheduling.Session{StudentID: fixture(9711), TutorID: fixture(9712), Status: scheduling.Accepted, EndsAt: end}
	for _, at := range []time.Time{end.Add(-time.Microsecond), end, end.Add(p.Attendance.NoShowReportWindow),
		end.Add(p.Attendance.NoShowReportWindow + time.Microsecond)} {
		_, err := attendance.AbsentParticipant(session, fixture(9711), at)
		probes = append(probes, agreementProbe{"no-show report at " + at.Sub(end).String(),
			`INSERT INTO attendance_reports (session_id,reporter_user_id,absent_user_id,reported_at) VALUES ($1,$2,$3,$4)`,
			[]any{fixture(9731), fixture(9711), fixture(9712), at}, err == nil})
	}

	// FR21: a stored report shows figures only for the minimum group.
	for _, people := range []int64{int64(p.Sponsors.MinimumGroup) - 1, int64(p.Sponsors.MinimumGroup)} {
		probes = append(probes, agreementProbe{"sponsor report figures for " + strconv.FormatInt(people, 10) + " people",
			`INSERT INTO sponsor_reports (sponsor_id,faculty_id,prepared_by_coordinator_id,period_start,period_end,semester_id,
				active_users,sessions_held) VALUES ($1,$2,$3,'2071-01-01','2071-02-28',$4,$5,0)`,
			[]any{fixture(9741), fixture(9701), fixture(9713), fixture(9704), people},
			!attendance.NewSponsorFigures(people, 0, 0, nil).Hidden()})
	}
	return probes
}

// agreementRows is the smallest data the probes need: one faculty, a tutor
// with an offering and a slot, a student, one session and one sponsor.
var agreementRows = []string{
	`INSERT INTO faculties (id,name) VALUES ($9701,'D19 agreement faculty')`,
	`INSERT INTO programs (id,faculty_id,name,level) VALUES ($9702,$9701,'D19 agreement program','BACHELOR')`,
	`INSERT INTO subjects (id,code,name) VALUES ($9703,'D19-AGREEMENT','D19 agreement subject')`,
	`INSERT INTO program_subjects VALUES ($9702,$9703)`,
	`INSERT INTO semesters (id,name,starts_at,ends_at) VALUES ($9704,'D19 agreement term','2071-01-01T00:00Z','2071-03-01T00:00Z')`,
	`INSERT INTO users (id,name,email) VALUES ($9711,'D19 agreement student','d19-agreement-student@uni.example'),
		($9712,'D19 agreement tutor','d19-agreement-tutor@uni.example'),($9713,'D19 agreement coordinator','d19-agreement-coord@uni.example')`,
	`INSERT INTO students (user_id,student_number,program_id) VALUES ($9711,'D19-AGREEMENT-S1',$9702),($9712,'D19-AGREEMENT-S2',$9702)`,
	`INSERT INTO coordinators (user_id,employee_number,faculty_id) VALUES ($9713,'D19-AGREEMENT-C1',$9701)`,
	`INSERT INTO tutor_profiles (student_id,description,approved_at) VALUES ($9712,'Policy tutor',now())`,
	`INSERT INTO tutor_applications (id,student_id,faculty_id,description,status,reviewed_at,reviewed_by_coordinator_id)
		VALUES ($9721,$9712,$9701,'Policy','APPROVED',now(),$9713)`,
	`INSERT INTO tutor_applications (id,student_id,faculty_id,description) VALUES ($9726,$9712,$9701,'Policy grade probe')`,
	`INSERT INTO tutor_qualifications (id,application_id,student_id,subject_id,grade) VALUES ($9722,$9721,$9712,$9703,18.50)`,
	`INSERT INTO tutor_offerings (id,tutor_id,subject_id,qualification_id,description) VALUES ($9723,$9712,$9703,$9722,'Policy')`,
	`INSERT INTO availability_slots (id,tutor_id,starts_at,ends_at,allowed_mode) VALUES ($9724,$9712,'2071-01-01T00:00Z','2071-03-01T00:00Z','BOTH')`,
	`INSERT INTO session_policies (id) VALUES ($9725)`,
	`INSERT INTO tutoring_sessions (id,student_id,tutor_id,offering_id,availability_slot_id,policy_id,semester_id,faculty_id,
		starts_at,ends_at,duration_minutes,mode,purpose,description,requested_at,expires_at)
		VALUES ($9731,$9711,$9712,$9723,$9724,$9725,$9704,$9701,'2071-01-10T10:00Z','2071-01-10T11:00Z',60,'ONLINE','HOMEWORK',
		'Policy probe','2071-01-10T07:00Z','2071-01-10T08:00Z')`,
	`INSERT INTO sponsors (id,name,branding_info) VALUES ($9741,'D19 agreement sponsor','')`,
}

// agreementRowSQL writes the fixture identifiers ($9701 and so on) as literals.
func agreementRowSQL(sql string) string {
	for n := 9741; n >= 9701; n-- {
		sql = strings.ReplaceAll(sql, "$"+strconv.Itoa(n), "'"+fixture(n)+"'::uuid")
	}
	return sql
}

// TestPolicyMatchesDatabase is the D19 agreement test: the database checks and
// the Go policy must accept and reject the same values, and the API and worker
// startup check must find no difference.
func TestPolicyMatchesDatabase(t *testing.T) {
	dsn := os.Getenv("TUTTI_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("run tests/integration/test_identity.sh for PostgreSQL")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	current := policy.Current()
	if err := schedulingpg.CheckPolicy(ctx, db, current); err != nil {
		t.Fatal(err)
	}
	changed := current
	changed.Booking.MinNotice += time.Hour
	if err := schedulingpg.CheckPolicy(ctx, db, changed); err == nil || !strings.Contains(err.Error(), "min_booking_notice_hours") {
		t.Fatalf("a changed policy was not reported: %v", err)
	}

	tx, err := db.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	for _, sql := range agreementRows {
		if _, err := tx.Exec(ctx, agreementRowSQL(sql)); err != nil {
			t.Fatalf("fixture %q: %v", sql, err)
		}
	}
	for _, probe := range agreementProbes(current) {
		savepoint, err := tx.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		_, err = savepoint.Exec(ctx, probe.sql, probe.args...)
		if rollback := savepoint.Rollback(ctx); rollback != nil {
			t.Fatal(rollback)
		}
		var pgErr *pgconn.PgError
		switch {
		case probe.wantOK && err != nil:
			t.Errorf("%s: Go allows it but the database rejects it: %v", probe.name, err)
		case !probe.wantOK && err == nil:
			t.Errorf("%s: Go rejects it but the database accepts it", probe.name)
		case !probe.wantOK && !(errors.As(err, &pgErr) && pgErr.Code == "23514"):
			t.Errorf("%s: rejected for another reason than a check: %v", probe.name, err)
		}
	}
}
