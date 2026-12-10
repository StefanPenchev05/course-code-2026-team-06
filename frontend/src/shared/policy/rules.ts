import type { Policy } from './types';

/** Thrown when the server's answer does not have the expected shape. */
export class PolicyFormatError extends Error {
  constructor(field: string) {
    super(`The rules from the server are incomplete (${field}).`);
    this.name = 'PolicyFormatError';
  }
}

const SHAPE: Record<keyof Policy, readonly string[]> = {
  booking: [
    'min_notice_hours',
    'urgent_notice_max_hours',
    'urgent_answer_hours',
    'urgent_start_buffer_hours',
    'standard_answer_hours',
    'standard_start_buffer_hours',
    'late_cancellation_hours',
    'introduction_minutes',
    'session_minutes',
    'start_step_minutes',
  ],
  attendance: ['no_show_report_hours', 'flag_violations'],
  tutoring: ['transcript_max_bytes', 'min_grade', 'max_grade'],
  feedback: ['min_rating', 'max_rating'],
  reminders: ['lead_hours'],
  sponsor_reports: ['minimum_group', 'delay_days'],
};

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/**
 * Checks the { data } of GET /public/policy field by field: every number is a
 * whole number and every list of lengths is non-empty. Anything else throws,
 * so a page never offers choices from half-read rules.
 */
export function parsePolicy(data: unknown): Policy {
  if (typeof data !== 'object' || data === null) throw new PolicyFormatError('data');
  for (const [group, fields] of Object.entries(SHAPE)) {
    const values = (data as Record<string, unknown>)[group];
    if (typeof values !== 'object' || values === null) throw new PolicyFormatError(group);
    for (const field of fields) {
      const value = (values as Record<string, unknown>)[field];
      const valid = Array.isArray(value) ? value.length > 0 && value.every((item) => isCount(item) && item > 0) : isCount(value);
      if (!valid) throw new PolicyFormatError(`${group}.${field}`);
    }
  }
  return data as Policy;
}

/** "1 hour", "24 hours", "7 days": whole days from two days on, like the server's messages. */
export function hoursText(hours: number): string {
  if (hours >= 48 && hours % 24 === 0) return `${hours / 24} days`;
  return hours === 1 ? '1 hour' : `${hours} hours`;
}

export function daysText(days: number): string {
  return days === 1 ? '1 day' : `${days} days`;
}
