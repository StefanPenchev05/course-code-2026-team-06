/** A sponsor in the coordinator's report form (FR21). Inactive sponsors are no longer thanked in the app. */
export interface Sponsor {
  id: string;
  name: string;
  is_active: boolean;
}

/** A whole semester that ended at least the policy's report delay (7 days today) ago. */
export interface ReportableSemester {
  id: string;
  name: string;
  starts_at: string;
  ends_at: string;
}

export interface SponsorReportOptions {
  sponsors: Sponsor[];
  semesters: ReportableSemester[];
}

/**
 * A stored, anonymous snapshot for one sponsor, faculty and semester (D17). It names no person.
 * The figures are null when hidden: all of them when fewer people than the policy's
 * minimum group took part, the average alone when fewer ratings than that exist.
 */
export interface SponsorReport {
  id: string;
  sponsor_name: string;
  faculty_name: string;
  semester_name: string;
  /** First and last day of the semester, YYYY-MM-DD. */
  period_start: string;
  period_end: string;
  created_at: string;
  active_users: number | null;
  sessions_held: number | null;
  average_rating: number | null;
  figures_hidden: boolean;
}
