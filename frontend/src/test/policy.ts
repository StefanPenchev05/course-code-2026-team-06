import type { Policy } from '../shared/policy';

/** TEST DOUBLE: the rules the Go API publishes today (backend/internal/platform/policy). */
export const testPolicy: Policy = {
  booking: {
    min_notice_hours: 3,
    urgent_notice_max_hours: 25,
    urgent_answer_hours: 1,
    urgent_start_buffer_hours: 2,
    standard_answer_hours: 48,
    standard_start_buffer_hours: 24,
    late_cancellation_hours: 24,
    introduction_minutes: [30],
    session_minutes: [60, 90, 120],
    start_step_minutes: 30,
  },
  attendance: { no_show_report_hours: 168, flag_violations: 2 },
  tutoring: { transcript_max_bytes: 5242880, min_grade: 15, max_grade: 20 },
  feedback: { min_rating: 1, max_rating: 5 },
  reminders: { lead_hours: 24 },
  sponsor_reports: { minimum_group: 5, delay_days: 7 },
};
