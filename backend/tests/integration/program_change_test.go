package integration_test

import (
	"errors"
	"net/http"
	"sync"
	"testing"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/bootstrap"
	identity "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
	identitypg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/postgres"
)

func TestTrustedProgramChange(t *testing.T) {
	isolatedRealtimeDatabase(t)
	f := newBookingFixture(t)
	operator := bootstrap.NewProgramChangeOperator(f.db)
	tutor := fixture(bookingTutor)
	f.exec(t, "INSERT INTO programs VALUES ($1,$3,'Shared','MASTER'),($2,$3,'Different','MASTER')", fixture(461), fixture(462), fixture(401))
	f.exec(t, "INSERT INTO program_subjects VALUES ($1,$2)", fixture(461), fixture(405))
	apply := func(from, to int, reference string) error {
		return identity.ApplyVerifiedProgramChange(f.ctx, operator, identity.ProgramChange{
			StudentID: tutor, ExpectedProgram: fixture(from), NewProgram: fixture(to), RecordReference: reference,
		})
	}

	if err := apply(403, 404, "ENROLLMENT/foreign"); !errors.Is(err, domain.ErrForbidden) {
		t.Fatal("cross-faculty change", err)
	}
	f.a.call(t, http.StatusNotFound, "POST", "/auth/program-change", nil, f.cookie[bookingTutor])
	original := f.request(t, 201, bookingStudent, 6*time.Hour, bookingOffer, bookingSlot)
	if err := apply(403, 461, "ENROLLMENT/shared"); err != nil {
		t.Fatal(err)
	}
	f.count(t, 1, "SELECT count(*) FROM tutor_offerings WHERE tutor_id=$1 AND is_active", tutor)

	f.exec(t, `CREATE FUNCTION fail_program_revalidation() RETURNS trigger LANGUAGE plpgsql AS $$
	BEGIN RAISE EXCEPTION 'fixture rejects offering update'; END $$;
	CREATE TRIGGER fail_program_revalidation BEFORE UPDATE ON tutor_offerings
	FOR EACH ROW EXECUTE FUNCTION fail_program_revalidation()`)
	if err := apply(461, 462, "ENROLLMENT/different"); err == nil {
		t.Fatal("offering revalidation failure committed")
	}
	f.count(t, 1, "SELECT count(*) FROM students WHERE user_id=$1 AND program_id=$2", tutor, fixture(461))
	f.count(t, 0, "SELECT count(*) FROM student_program_history WHERE record_reference='ENROLLMENT/different'")
	f.exec(t, "DROP TRIGGER fail_program_revalidation ON tutor_offerings; DROP FUNCTION fail_program_revalidation()")

	f.exec(t, `CREATE FUNCTION fail_program_audit() RETURNS trigger LANGUAGE plpgsql AS $$
	BEGIN RAISE EXCEPTION 'fixture rejects audit'; END $$;
	CREATE TRIGGER fail_program_audit BEFORE INSERT ON student_program_history
	FOR EACH ROW EXECUTE FUNCTION fail_program_audit()`)
	if err := apply(461, 462, "ENROLLMENT/different"); err == nil {
		t.Fatal("audit failure committed")
	}
	f.count(t, 1, "SELECT count(*) FROM students WHERE user_id=$1 AND program_id=$2", tutor, fixture(461))
	f.count(t, 0, "SELECT count(*) FROM tutor_offering_deactivations")
	f.exec(t, "DROP TRIGGER fail_program_audit ON student_program_history; DROP FUNCTION fail_program_audit()")

	results := make(chan error, 2)
	var wg sync.WaitGroup
	racingBooking := make(chan int, 1)
	go func() {
		racingBooking <- f.a.request("POST", "/sessions", origin, f.payload(8*time.Hour, bookingOffer, bookingSlot), f.cookie[bookingStudent]).Code
	}()
	for range 2 {
		wg.Add(1)
		go func() { defer wg.Done(); results <- apply(461, 462, "ENROLLMENT/different") }()
	}
	wg.Wait()
	close(results)
	for err := range results {
		if err != nil {
			t.Fatal(err)
		}
	}
	if code := <-racingBooking; code != 201 && code != 422 {
		t.Fatalf("unexpected response from booking concurrent with program change: %d", code)
	}
	f.count(t, 1, "SELECT count(*) FROM student_program_history WHERE record_reference='ENROLLMENT/different' AND recorded_by=session_user")
	f.count(t, 1, "SELECT count(*) FROM tutor_offering_deactivations WHERE offering_id=$1", fixture(bookingOffer))
	f.count(t, 1, "SELECT count(*) FROM tutoring_sessions WHERE id=$1 AND status='REQUESTED'", original)
	f.count(t, 2, "SELECT count(*) FROM session_participant_blocks WHERE session_id=$1", original)
	f.request(t, 422, bookingStudent, 10*time.Hour, bookingOffer, bookingSlot)
	if err := apply(462, 461, "ENROLLMENT/return"); err != nil {
		t.Fatal(err)
	}
	f.count(t, 0, "SELECT count(*) FROM tutor_offerings WHERE tutor_id=$1 AND is_active", tutor)
	f.count(t, 1, "SELECT count(*) FROM tutor_qualifications WHERE student_id=$1", tutor)
	f.count(t, 1, "SELECT count(*) FROM tutor_applications WHERE student_id=$1 AND status='APPROVED'", tutor)
}

func TestTrustedOIDCStudentOnboarding(t *testing.T) {
	isolatedRealtimeDatabase(t)
	f := newBookingFixture(t)
	repo := identitypg.New(f.db)
	const issuer = "https://idp.example.test"
	account := domain.StudentDetails{Name: "Synthetic enrollee", Email: "new@uni.example",
		StudentNumber: "NEW-VERIFIED-ENTRY", ProgramID: fixture(403)}
	verified := domain.VerifiedIdentity{Issuer: issuer, Subject: "verified-exact-subject"}
	allowed := []string{"uni.example"}
	id, err := identity.ProvisionOIDCStudent(f.ctx, repo, issuer, allowed, account, verified)
	if err != nil {
		t.Fatal(err)
	}
	resolver, err := identity.NewOIDCIdentityResolver(repo, issuer)
	if err != nil {
		t.Fatal(err)
	}
	p, err := resolver.ResolveOIDCIdentity(f.ctx, verified)
	if err != nil || p.ID != id || p.Verification != domain.Pending || !p.Student || p.VerifiedStudent() || p.Coordinator() {
		t.Fatal("unexpected onboarding principal", err)
	}
	f.count(t, 1, "SELECT count(*) FROM users WHERE id=$1 AND password_hash IS NULL", id)
	account.Email, account.StudentNumber = "other@uni.example", "SECOND-VERIFIED-ENTRY"
	if _, err := identity.ProvisionOIDCStudent(f.ctx, repo, issuer, allowed, account, verified); !errors.Is(err, domain.ErrConflict) {
		t.Fatal("binding collision", err)
	}
	f.count(t, 0, "SELECT count(*) FROM users WHERE email=$1", account.Email)
	account.Email = "book-student@uni.example"
	verified.Subject = "different-subject"
	if _, err := identity.ProvisionOIDCStudent(f.ctx, repo, issuer, allowed, account, verified); !errors.Is(err, domain.ErrConflict) {
		t.Fatal("email collision", err)
	}
	if _, err := resolver.ResolveOIDCIdentity(f.ctx, verified); !errors.Is(err, domain.ErrOIDCIdentityUnlinked) {
		t.Fatal("email conflict created a binding", err)
	}
}
