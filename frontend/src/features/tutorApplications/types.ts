/**
 * Shapes of the tutor-application API, copied from the Go JSON tags in
 * backend/internal/tutoring/domain/tutoring.go and interfaces/http/handler.go.
 *
 * Applicants can read their own extraction. Verification notes are coordinator-only.
 */

export interface Transcript {
  extraction_result: 'MATCH' | 'MISMATCH' | 'SUBJECT_NOT_FOUND' | 'UNREADABLE';
  extracted_grade: string | null;
  file_available: boolean;
  file_size_bytes: number;
  uploaded_at?: string;
  processed_at?: string;
  file_deleted_at?: string;
}

export type ApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/** Item of GET /tutor-applications/me and GET /coordinator/tutor-applications. */
export interface TutorApplication {
  extraction_result?: Transcript['extraction_result'];
  transcript?: Transcript;
  id: string;
  /** The applicant's user ID. The API doesn't return the applicant's name. */
  student_id: string;
  subject_id: string;
  subject_name: string;
  status: ApplicationStatus;
  submitted_at: string;
  reviewed_at?: string;
  rejection_reason?: string;
}

/** GET /coordinator/tutor-applications/{id} → { data }. Coordinators of the applicant's faculty only. */
export interface ApplicationReviewDetail extends TutorApplication {
  verified_grade?: string;
  verification_note?: string;
  /** Exact decimal string, for example "17.50". */
  grade: string;
  description: string;
}

/** Form values serialized into a single multipart submission by applicationsApi. */
export interface ApplicationSubmission {
  transcript: File;
  subject_id: string;
  grade: number;
  description: string;
}

/** 201 response of POST /tutor-applications. */
export interface ApplicationCreated {
  application_id: string;
  status: ApplicationStatus;
}
