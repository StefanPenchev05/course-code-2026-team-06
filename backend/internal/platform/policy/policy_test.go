package policy

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestCurrentPolicyIsValidAndCopied(t *testing.T) {
	p := Current()
	if err := p.Validate(); err != nil {
		t.Fatal(err)
	}
	minutes := p.Booking.AllowedMinutes(false)
	minutes[0] = 1
	p.Booking.SessionMinutes[0] = 1
	if Current().Booking.SessionMinutes[0] != 60 {
		t.Fatal("the policy in force was changed through a copy")
	}
	broken := Current()
	broken.Booking.MinNotice = 90 * time.Minute
	broken.Booking.UrgentStartBuffer = 4 * time.Hour
	broken.Booking.SessionMinutes[2] = 100
	broken.Feedback.MaxRating = 1
	broken.Sponsors.ReportDelay = 36 * time.Hour
	err := broken.Validate()
	for _, want := range []string{"whole number of hours", "time to answer", "multiples of 30", "ordered", "whole number of days"} {
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Fatalf("missing %q in %v", want, err)
		}
	}
}

func TestStartGrid(t *testing.T) {
	b := Current().Booking
	cet := time.FixedZone("CET", 3600)
	for _, start := range []time.Time{
		time.Date(2030, 1, 7, 10, 0, 0, 0, time.UTC),
		time.Date(2030, 1, 7, 10, 30, 0, 0, time.UTC),
		time.Date(2030, 1, 7, 9, 30, 0, 0, cet),
		time.Date(2030, 1, 7, 0, 0, 0, 0, cet),
	} {
		if !b.OnStartGrid(start) {
			t.Fatal("grid start refused:", start)
		}
	}
	for _, start := range []time.Time{
		time.Date(2030, 1, 7, 10, 15, 0, 0, time.UTC),
		time.Date(2030, 1, 7, 10, 29, 0, 0, time.UTC),
		time.Date(2030, 1, 7, 10, 30, 1, 0, time.UTC),
		time.Date(2030, 1, 7, 10, 0, 0, 1000, time.UTC),
		time.Date(2030, 1, 7, 9, 45, 0, 0, cet),
	} {
		if b.OnStartGrid(start) {
			t.Fatal("off-grid start accepted:", start)
		}
	}
	broken := Current()
	broken.Booking.StartGrid = 45 * time.Minute
	if err := broken.Validate(); err == nil || !strings.Contains(err.Error(), "divides an hour") {
		t.Fatal(err)
	}
	broken.Booking.StartGrid = 0
	if broken.Booking.OnStartGrid(time.Date(2030, 1, 7, 10, 0, 0, 0, time.UTC)) {
		t.Fatal("a policy without a grid accepted a start")
	}
	broken.Booking.StartGrid = 20 * time.Minute
	if err := broken.Validate(); err == nil || !strings.Contains(err.Error(), "multiples of 20") {
		t.Fatal(err)
	}
}

func TestHoursText(t *testing.T) {
	for d, want := range map[time.Duration]string{time.Hour: "1 hour", 3 * time.Hour: "3 hours", 24 * time.Hour: "24 hours", 168 * time.Hour: "7 days"} {
		if got := HoursText(d); got != want {
			t.Fatal(d, got)
		}
	}
}

func TestPublishedPolicy(t *testing.T) {
	w := httptest.NewRecorder()
	ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/public/policy", nil))
	want := `{"data":{"booking":{"min_notice_hours":3,"urgent_notice_max_hours":25,"urgent_answer_hours":1,` +
		`"urgent_start_buffer_hours":2,"standard_answer_hours":48,"standard_start_buffer_hours":24,"late_cancellation_hours":24,` +
		`"introduction_minutes":[30],"session_minutes":[60,90,120],"start_step_minutes":30},"attendance":{"no_show_report_hours":168,"flag_violations":2},` +
		`"tutoring":{"transcript_max_bytes":5242880,"min_grade":15,"max_grade":20},"feedback":{"min_rating":1,"max_rating":5},"reminders":{"lead_hours":24},` +
		`"sponsor_reports":{"minimum_group":5,"delay_days":7}}}` + "\n"
	if w.Code != 200 || w.Body.String() != want || w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("%d %v %s", w.Code, w.Header(), w.Body.String())
	}
	w = httptest.NewRecorder()
	ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/public/policy?x=1", nil))
	if w.Code != 400 {
		t.Fatal(w.Code)
	}
}
