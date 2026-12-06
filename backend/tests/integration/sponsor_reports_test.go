package integration_test

import (
	"log/slog"
	"net/http"
	"strings"
	"testing"
	"time"

	coordination "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/application"
	coordpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/infrastructure/postgres"
	coordhttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/interfaces/http"
	feedbackpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/feedback/infrastructure/postgres"
	identitypg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/postgres"
)

// TestSponsorReports checks FR21/FR22 with decisions D17/D18: whole past
// semesters only, the minimum group of five, figures frozen by the first
// report of a faculty and semester, faculty scope, the CSV export without
// identifiers, immutable snapshots and the public list of active sponsors.
func TestSponsorReports(t *testing.T) {
	isolatedRealtimeDatabase(t)
	f := newBookingFixture(t)
	now := func() time.Time { return time.UnixMicro(f.clock.Load()) }
	mux := http.NewServeMux()
	coordhttp.NewSponsorReports(coordination.NewSponsorReports(coordpg.NewSponsorReports(f.db, coordpg.SponsorReportDependencies{
		ReadFaculty: identitypg.ReadCoordinatorFaculty, LockFaculty: identitypg.LockCoordinatorFaculty, Activity: feedbackpg.ReportActivity,
	}), now), slog.Default()).RegisterRoutes(mux, f.auth)
	a := api{mux}

	// Completed sessions of the fixture faculty ("Booking Science"). The fixture
	// term runs from 1 January to 1 February 2027, midnight UTC.
	f.exec(t, "INSERT INTO session_policies (id) VALUES ($1)", fixture(4601))
	f.exec(t, "INSERT INTO semesters VALUES ($1,'Autumn block','2026-11-01T00:00+01:00','2026-12-01T00:00+01:00')", fixture(4602))
	f.exec(t, `INSERT INTO availability_slots (id,tutor_id,starts_at,ends_at,allowed_mode)
		VALUES ($1,$2,'2026-11-02T00:00Z','2026-11-03T00:00Z','BOTH')`, fixture(4621), fixture(bookingTutor))
	for _, id := range []int{4611, 4612} {
		f.exec(t, "INSERT INTO users (id,name,email) VALUES ($1,'Sponsor fixture',$2)", fixture(id), fixture(id)+"@uni.example")
		f.exec(t, "INSERT INTO students VALUES ($1,$2,$3)", fixture(id), fixture(id), fixture(403))
	}
	completed := func(id, student, tutor, offering, slot, semester int, start time.Time, rating int) {
		t.Helper()
		f.exec(t, `INSERT INTO tutoring_sessions (id,student_id,tutor_id,offering_id,availability_slot_id,policy_id,semester_id,
			faculty_id,starts_at,ends_at,duration_minutes,mode,purpose,description,status,requested_at,expires_at,responded_at,
			meeting_link,completed_at,completed_by_tutor_id)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::timestamptz,$9::timestamptz+interval '1 hour',60,'ONLINE','HOMEWORK','Sponsor fixture',
				'COMPLETED',$9::timestamptz-interval '72 hours',$9::timestamptz-interval '24 hours',$9::timestamptz-interval '48 hours',
				'https://example.edu/meeting',$9::timestamptz+interval '1 hour',$3)`,
			fixture(id), fixture(student), fixture(tutor), fixture(offering), fixture(slot), fixture(4601), fixture(semester),
			fixture(401), start)
		f.exec(t, "INSERT INTO feedback (session_id,rating) VALUES ($1,$2)", fixture(id), rating)
	}
	day := func(n int) time.Time { return f.start.AddDate(0, 0, n-1).Add(10 * time.Hour) }
	// Six people (one tutor also learns) in five sessions with five ratings.
	completed(4631, bookingStudent, bookingTutor, bookingOffer, bookingSlot, 406, day(2), 5)
	completed(4632, bookingOtherStudent, bookingTutor, bookingOffer, bookingSlot, 406, day(3), 4)
	completed(4633, 4611, bookingOtherTutor, bookingOtherOffer, bookingOtherSlot, 406, day(4), 3)
	completed(4634, 4612, bookingOtherTutor, bookingOtherOffer, bookingOtherSlot, 406, day(5), 4)
	completed(4635, bookingTutor, bookingOtherTutor, bookingOtherOffer, bookingOtherSlot, 406, day(6), 5)
	// Two people only in the autumn block.
	completed(4637, bookingOtherStudent, bookingTutor, bookingOffer, 4621, 4602, time.Date(2026, 11, 2, 10, 0, 0, 0, time.UTC), 2)
	f.exec(t, `INSERT INTO sponsors (id,name,branding_info,is_active)
		VALUES ($1,'City Bank','',true),($2,'Acme Foundation','',true),($3,'Old Partner','',false)`, fixture(4641), fixture(4642), fixture(4643))

	// FR22: everyone, also without signing in, sees the active sponsors by name only.
	if w := a.call(t, 200, "GET", "/public/sponsors", nil, nil); w.Body.String() != `{"data":[{"name":"Acme Foundation"},{"name":"City Bank"}]}`+"\n" {
		t.Fatal(w.Body.String())
	}

	coordinator, other := f.cookie[bookingCoordinator], f.cookie[bookingHomeCoordinator]
	a.call(t, 401, "GET", "/coordinator/sponsor-reports/options", nil, nil)
	a.call(t, 403, "GET", "/coordinator/sponsor-reports", nil, f.cookie[bookingStudent])
	body := map[string]string{"sponsor_id": fixture(4642), "semester_id": fixture(406)}
	if w := a.request("POST", "/coordinator/sponsor-reports", "", body, coordinator); w.Code != 403 {
		t.Fatal("a write without the same origin was accepted", w.Code)
	}
	create := func(code int, cookie *http.Cookie, sponsor, semester int) map[string]any {
		t.Helper()
		w := a.call(t, code, "POST", "/coordinator/sponsor-reports", map[string]string{"sponsor_id": fixture(sponsor), "semester_id": fixture(semester)}, cookie)
		if code != 201 {
			return nil
		}
		assertPrivate(t, w.Body.String())
		if strings.Contains(w.Body.String(), fixture(bookingCoordinator)) || strings.Contains(w.Body.String(), "prepared_by") {
			t.Fatal("a report names its author", w.Body.String())
		}
		return fields(t, w)["data"].(map[string]any)
	}

	// A semester can be reported seven days after its end, not a microsecond earlier.
	reportable := 38 * 24 * time.Hour // 8 February 2027
	f.setTime(reportable - time.Microsecond)
	options := fields(t, a.call(t, 200, "GET", "/coordinator/sponsor-reports/options", nil, coordinator))["data"].(map[string]any)
	if semesters := options["semesters"].([]any); len(semesters) != 1 || semesters[0].(map[string]any)["id"] != fixture(4602) {
		t.Fatal(semesters)
	}
	sponsors := options["sponsors"].([]any)
	if len(sponsors) != 3 || sponsors[0].(map[string]any)["name"] != "Acme Foundation" ||
		sponsors[2].(map[string]any)["name"] != "Old Partner" || sponsors[2].(map[string]any)["is_active"] != false {
		t.Fatal(sponsors)
	}
	create(422, coordinator, 4642, 406)
	create(422, coordinator, 4642, 4699) // unknown semester
	create(422, coordinator, 4699, 4602) // unknown sponsor

	f.setTime(reportable)
	first := create(201, coordinator, 4642, 406)
	// The fixture term ends at midnight UTC, which is 1 February in Luxembourg.
	for k, want := range map[string]any{"sponsor_name": "Acme Foundation", "faculty_name": "Booking Science", "semester_name": "Booking term",
		"period_start": "2027-01-01", "period_end": "2027-02-01", "created_at": "2027-02-08T00:00:00Z",
		"active_users": 6.0, "sessions_held": 5.0, "average_rating": 4.2, "figures_hidden": false} {
		if first[k] != want {
			t.Fatalf("%s = %v, want %v", k, first[k], want)
		}
	}
	create(409, coordinator, 4642, 406) // one report per sponsor and semester

	// A later completion changes nothing: the next sponsor gets the frozen figures.
	completed(4636, 4611, bookingTutor, bookingOffer, bookingSlot, 406, day(7), 1)
	f.setTime(reportable + time.Minute)
	second := create(201, coordinator, 4641, 406)
	for _, k := range []string{"active_users", "sessions_held", "average_rating", "period_start", "period_end", "figures_hidden"} {
		if second[k] != first[k] {
			t.Fatalf("%s = %v, want the frozen %v", k, second[k], first[k])
		}
	}

	// Fewer than five people: every figure is hidden. An inactive sponsor can still get a report.
	f.setTime(reportable + 2*time.Minute)
	small := create(201, coordinator, 4643, 4602)
	if small["figures_hidden"] != true || small["active_users"] != nil || small["sessions_held"] != nil ||
		small["average_rating"] != nil || small["period_start"] != "2026-11-01" || small["period_end"] != "2026-11-30" {
		t.Fatal(small)
	}
	// Another faculty counts only its own sessions; it has none here.
	f.setTime(reportable + 3*time.Minute)
	if foreign := create(201, other, 4642, 406); foreign["faculty_name"] != "Booking Engineering" || foreign["figures_hidden"] != true {
		t.Fatal(foreign)
	}

	// Every coordinator of the faculty sees its reports, newest first; nobody else does.
	list := fields(t, a.call(t, 200, "GET", "/coordinator/sponsor-reports?limit=2", nil, coordinator))
	data := list["data"].([]any)
	if len(data) != 2 || data[0].(map[string]any)["id"] != small["id"] || data[1].(map[string]any)["id"] != second["id"] ||
		list["pagination"].(map[string]any)["has_more"] != true {
		t.Fatal(list)
	}
	if more := fields(t, a.call(t, 200, "GET", "/coordinator/sponsor-reports?limit=2&offset=2", nil, coordinator))["data"].([]any); len(more) != 1 || more[0].(map[string]any)["id"] != first["id"] {
		t.Fatal(more)
	}
	if foreign := fields(t, a.call(t, 200, "GET", "/coordinator/sponsor-reports", nil, other))["data"].([]any); len(foreign) != 1 {
		t.Fatal(foreign)
	}
	a.call(t, 400, "GET", "/coordinator/sponsor-reports?faculty_id="+fixture(402), nil, coordinator)
	a.call(t, 404, "GET", "/coordinator/sponsor-reports/"+first["id"].(string)+"/export", nil, other)
	a.call(t, 422, "GET", "/coordinator/sponsor-reports/not-an-id/export", nil, coordinator)

	// The CSV file has one header and one row, without identifiers or people.
	w := a.request("GET", "/coordinator/sponsor-reports/"+first["id"].(string)+"/export", origin, nil, coordinator)
	csv := w.Body.String()
	if w.Code != 200 || w.Header().Get("Content-Type") != "text/csv; charset=utf-8" ||
		w.Header().Get("Content-Disposition") != `attachment; filename="tutti-sponsor-report-2027-01-01.csv"` ||
		csv != "sponsor,faculty,semester,period_start,period_end,created_at,active_users,sessions_held,average_rating,note\r\n"+
			"Acme Foundation,Booking Science,Booking term,2027-01-01,2027-02-01,2027-02-08T00:00:00Z,6,5,4.20,\r\n" {
		t.Fatalf("%d %v %q", w.Code, w.Header(), csv)
	}
	for _, private := range []string{first["id"].(string), fixture(bookingCoordinator), "book-coord", "@uni.example"} {
		if strings.Contains(csv, private) {
			t.Fatal("the export contains", private)
		}
	}

	// Reports are snapshots: the database refuses to change or delete them.
	for _, sql := range []string{"UPDATE sponsor_reports SET active_users=99", "DELETE FROM sponsor_reports", "TRUNCATE sponsor_reports"} {
		if _, err := f.db.Exec(f.ctx, sql); err == nil || !strings.Contains(err.Error(), "immutable") {
			t.Fatal(sql, err)
		}
	}
	f.count(t, 3, "SELECT count(*) FROM sponsor_reports WHERE prepared_by_coordinator_id=$1", fixture(bookingCoordinator))
}
