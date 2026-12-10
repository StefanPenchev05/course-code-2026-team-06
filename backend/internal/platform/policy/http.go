package policy

import (
	"encoding/json"
	"net/http"
	"time"
)

const TranscriptMaxBytes = 5 << 20

// View is the published form of the policy: hours, minutes and plain counts.
type View struct {
	Booking struct {
		MinNoticeHours           int   `json:"min_notice_hours"`
		UrgentNoticeMaxHours     int   `json:"urgent_notice_max_hours"`
		UrgentAnswerHours        int   `json:"urgent_answer_hours"`
		UrgentStartBufferHours   int   `json:"urgent_start_buffer_hours"`
		StandardAnswerHours      int   `json:"standard_answer_hours"`
		StandardStartBufferHours int   `json:"standard_start_buffer_hours"`
		LateCancellationHours    int   `json:"late_cancellation_hours"`
		IntroductionMinutes      []int `json:"introduction_minutes"`
		SessionMinutes           []int `json:"session_minutes"`
		StartStepMinutes         int   `json:"start_step_minutes"`
	} `json:"booking"`
	Attendance struct {
		NoShowReportHours int `json:"no_show_report_hours"`
		FlagViolations    int `json:"flag_violations"`
	} `json:"attendance"`
	Tutoring struct {
		TranscriptMaxBytes int `json:"transcript_max_bytes"`
		MinGrade           int `json:"min_grade"`
		MaxGrade           int `json:"max_grade"`
	} `json:"tutoring"`
	Feedback struct {
		MinRating int `json:"min_rating"`
		MaxRating int `json:"max_rating"`
	} `json:"feedback"`
	Reminders struct {
		LeadHours int `json:"lead_hours"`
	} `json:"reminders"`
	SponsorReports struct {
		MinimumGroup int `json:"minimum_group"`
		DelayDays    int `json:"delay_days"`
	} `json:"sponsor_reports"`
}

// View converts the policy for publication.
func (p Policy) View() View {
	var v View
	h := func(d interface{ Hours() float64 }) int { return int(d.Hours()) }
	v.Booking.MinNoticeHours = h(p.Booking.MinNotice)
	v.Booking.UrgentNoticeMaxHours = h(p.Booking.UrgentNoticeMax)
	v.Booking.UrgentAnswerHours = h(p.Booking.UrgentAnswerTime)
	v.Booking.UrgentStartBufferHours = h(p.Booking.UrgentStartBuffer)
	v.Booking.StandardAnswerHours = h(p.Booking.StandardAnswerTime)
	v.Booking.StandardStartBufferHours = h(p.Booking.StandardStartBuffer)
	v.Booking.LateCancellationHours = h(p.Booking.LateCancellation)
	v.Booking.IntroductionMinutes = p.Booking.AllowedMinutes(true)
	v.Booking.SessionMinutes = p.Booking.AllowedMinutes(false)
	v.Booking.StartStepMinutes = int(p.Booking.StartGrid / time.Minute)
	v.Attendance.NoShowReportHours = h(p.Attendance.NoShowReportWindow)
	v.Attendance.FlagViolations = p.Attendance.FlagViolations
	v.Tutoring.TranscriptMaxBytes = TranscriptMaxBytes
	v.Tutoring.MinGrade, v.Tutoring.MaxGrade = p.Tutoring.MinGrade, p.Tutoring.MaxGrade
	v.Feedback.MinRating, v.Feedback.MaxRating = p.Feedback.MinRating, p.Feedback.MaxRating
	v.Reminders.LeadHours = h(p.Reminders.Lead)
	v.SponsorReports.MinimumGroup = p.Sponsors.MinimumGroup
	v.SponsorReports.DelayDays = h(p.Sponsors.ReportDelay) / 24
	return v
}

// ServeHTTP answers GET /api/v1/public/policy: the rules every user agrees to,
// so no session is needed. The browser offers only choices these rules allow;
// the server checks them again.
func ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if r.URL.RawQuery != "" {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(struct {
			Error string `json:"error"`
		}{"query parameters are not supported"})
		return
	}
	_ = json.NewEncoder(w).Encode(struct {
		Data View `json:"data"`
	}{Current().View()})
}
