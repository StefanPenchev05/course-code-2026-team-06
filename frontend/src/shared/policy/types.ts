/**
 * The business-rule numbers published by GET /api/v1/public/policy (D19).
 * The server owns them; the browser only uses them to offer allowed choices
 * and to explain the rules. Every request is checked again by the server.
 */
export interface Policy {
  booking: BookingPolicy;
  attendance: { no_show_report_hours: number; flag_violations: number };
  tutoring: { transcript_max_bytes: number; min_grade: number; max_grade: number };
  feedback: RatingScale;
  reminders: { lead_hours: number };
  sponsor_reports: { minimum_group: number; delay_days: number };
}

export interface BookingPolicy {
  min_notice_hours: number;
  urgent_notice_max_hours: number;
  urgent_answer_hours: number;
  urgent_start_buffer_hours: number;
  standard_answer_hours: number;
  standard_start_buffer_hours: number;
  late_cancellation_hours: number;
  introduction_minutes: number[];
  session_minutes: number[];
  /** Sessions start every this many minutes, on the hour and the half hour (D22). */
  start_step_minutes: number;
}

export interface RatingScale {
  min_rating: number;
  max_rating: number;
}
