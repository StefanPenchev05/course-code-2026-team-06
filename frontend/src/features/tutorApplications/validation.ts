import type { Policy } from '../../shared/policy';

/**
 * Form checks for a quick, friendly answer. They mirror the backend rules
 * (backend/internal/tutoring), but the backend still makes the final decision.
 * The grade range comes from the server's policy (FR11, D19).
 */

export type GradeRange = Pick<Policy['tutoring'], 'min_grade' | 'max_grade'>;

export const DESCRIPTION_MAX_BYTES = 4000;
export const REJECTION_REASON_MAX_BYTES = 2000;

/** Size in UTF-8 bytes. The backend limits bytes, not characters (é counts as 2). */
export function byteLength(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

// Same format as domain.ParseGrade: two digits, optionally up to two decimals.
const GRADE_PATTERN = /^\d{2}(\.\d{1,2})?$/;

/**
 * Turns what the student typed into the number the API expects, or null if
 * it isn't a valid grade. Accepts a decimal comma ("17,5"). Valid: the
 * policy's range, for example 15.00–20.00.
 */
export function parseGrade(input: string, range: GradeRange): number | null {
  const normalized = input.trim().replace(',', '.');
  if (!GRADE_PATTERN.test(normalized)) return null;
  const grade = Number(normalized);
  return grade >= range.min_grade && grade <= range.max_grade ? grade : null;
}

export interface ApplicationFieldErrors {
  grade?: string;
  description?: string;
}

export function validateApplication(grade: string, description: string, range: GradeRange): ApplicationFieldErrors {
  const errors: ApplicationFieldErrors = {};
  if (!grade.trim()) {
    errors.grade = 'Enter your grade in this subject.';
  } else if (parseGrade(grade, range) === null) {
    const example = (range.min_grade + range.max_grade) / 2;
    errors.grade = `Enter a grade from ${range.min_grade} to ${range.max_grade} with at most two decimals, for example ${example}.`;
  }

  const text = description.trim();
  if (!text) {
    errors.description = 'Tell the coordinator why you want to tutor this subject.';
  } else if (byteLength(text) > DESCRIPTION_MAX_BYTES) {
    errors.description = 'This text is too long. Shorten it to about 4,000 characters.';
  }
  return errors;
}

/** Returns an error message, or undefined if the reason can be sent. */
export function validateRejectionReason(reason: string): string | undefined {
  const text = reason.trim();
  if (!text) return 'Give a reason. The student will see it.';
  if (byteLength(text) > REJECTION_REASON_MAX_BYTES) return 'The reason is too long. Shorten it to about 2,000 characters.';
  return undefined;
}
