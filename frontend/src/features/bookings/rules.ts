import { ApiError } from '../../shared/api/client';
import { errorMessage } from '../../shared/api/errors';
import type { BookingPolicy } from '../../shared/policy';
import type { Purpose, SessionStatus } from './types';

/**
 * Booking choices. The numbers (lengths, notice, late cancellation) come from
 * the server's policy (D19, GET /public/policy) and are used only to offer
 * valid choices. The server checks them again when booking.
 */

export const PURPOSES: { value: Purpose; label: string }[] = [
  { value: 'INTRODUCTION', label: 'Introduction (get to know the tutor)' },
  { value: 'HOMEWORK', label: 'Homework help' },
  { value: 'EXAM_PREPARATION', label: 'Exam preparation' },
  { value: 'COURSE_REVIEW', label: 'Course review' },
  { value: 'OTHER', label: 'Something else' },
];

/** The allowed lengths in minutes: an introduction has its own, every other purpose shares the rest (FR4). */
export function purposeMinutes(purpose: Purpose, booking: BookingPolicy): number[] {
  return purpose === 'INTRODUCTION' ? booking.introduction_minutes : booking.session_minutes;
}

export const PURPOSE_LABEL: Record<Purpose, string> = Object.fromEntries(PURPOSES.map((p) => [p.value, p.label.split(' (')[0]])) as Record<
  Purpose,
  string
>;

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
/** A little margin so a start time offered now still has the minimum notice when the request arrives. */
const NOTICE_MARGIN_MS = 5 * 60 * 1000;
export const DESCRIPTION_MAX_BYTES = 4000;
export const REASON_MAX_BYTES = 2000;
export const MEETING_LINK_MAX_BYTES = 2048;
export const MEETING_ROOM_MAX_BYTES = 500;

/** The meeting-link rule of domain.Meeting.Validate: http(s), a host, no spaces, no user info. */
export function validMeetingLink(value: string): boolean {
  if (!value || /\s/.test(value) || byteLength(value) > MEETING_LINK_MAX_BYTES) return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname !== '' && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Whether the tutor may mark the session completed: only once its scheduled end has passed. */
export function hasEnded(endsAt: string, now = new Date()): boolean {
  return now.getTime() >= new Date(endsAt).getTime();
}

/**
 * Start times on the policy's start grid (every 30 minutes, on the hour and
 * half hour, D22) inside a free interval where a session of `minutes` fits and
 * that start at least the policy's minimum notice from now (FR6). The server
 * refuses any other start.
 */
export function startOptions(
  window: { starts_at: string; ends_at: string },
  minutes: number,
  booking: Pick<BookingPolicy, 'min_notice_hours' | 'start_step_minutes'>,
  now = new Date(),
): Date[] {
  const step = booking.start_step_minutes * MINUTE_MS;
  const from = new Date(window.starts_at).getTime();
  const to = new Date(window.ends_at).getTime();
  const earliest = now.getTime() + booking.min_notice_hours * HOUR_MS + NOTICE_MARGIN_MS;
  const first = Math.ceil(Math.max(from, earliest) / step) * step;
  const options: Date[] = [];
  for (let start = first; start + minutes * MINUTE_MS <= to; start += step) options.push(new Date(start));
  return options;
}

/**
 * The first free time a student could book now (D05, D19): the earliest start
 * the booking form would offer for the shortest length of the policy, until the
 * end of its free interval. null when no interval has such a start, for example
 * when the only free time begins within the minimum notice and is too short.
 */
export function firstBookableTime<T extends { starts_at: string; ends_at: string }>(
  windows: T[],
  booking: Pick<BookingPolicy, 'min_notice_hours' | 'introduction_minutes' | 'session_minutes' | 'start_step_minutes'>,
  now = new Date(),
): T | null {
  const shortest = Math.min(...booking.introduction_minutes, ...booking.session_minutes);
  let best: T | null = null;
  for (const window of windows) {
    const [first] = startOptions(window, shortest, booking, now);
    if (first && (!best || first.getTime() < new Date(best.starts_at).getTime())) {
      best = { ...window, starts_at: first.toISOString() };
    }
  }
  return best;
}

/** Cancelling closer to the start than the policy's limit is late (FR8); exactly the limit is not. */
export function isLateCancellation(startsAt: string, booking: Pick<BookingPolicy, 'late_cancellation_hours'>, now = new Date()): boolean {
  return new Date(startsAt).getTime() - now.getTime() < booking.late_cancellation_hours * HOUR_MS;
}

/**
 * Cancelling closes at the scheduled start (D14); the start instant itself still counts.
 * Afterwards a missed session is handled with a no-show report. The server checks it again.
 */
export function cancellationClosed(startsAt: string, now = new Date()): boolean {
  return now.getTime() > new Date(startsAt).getTime();
}

export function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** Turns a refused booking or cancellation into a sentence the student can act on. */
export function bookingError(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    if (/reservation/i.test(error.message)) {
      return 'You or the tutor already have a session at this time. Choose another time.';
    }
    if (/expired/i.test(error.message)) return 'This request has expired: the answer deadline has passed.';
    if (/already started/i.test(error.message)) {
      return 'This session has already started, so it can no longer be cancelled. If someone did not come, report a no-show after it ends.';
    }
    return 'This session was changed in the meantime (for example answered or cancelled). The list now shows its current status.';
  }
  if (error instanceof ApiError && error.status === 422) {
    const message = error.message;
    // "booking requires at least 3 hours of notice": the server names its own number.
    const notice = /at least (.+?) of notice/i.exec(message);
    if (notice) return `Sessions must be booked at least ${notice[1]} in advance. Choose a later time.`;
    if (/fit the window/i.test(message)) return 'That time is no longer free or doesn’t fit the tutor’s free time. Choose another time.';
    if (/both programs/i.test(message)) return 'This subject isn’t part of both your program and the tutor’s, so it can’t be booked.';
    if (/no longer approved/i.test(message)) return 'The tutor no longer teaches this subject.';
    if (/yourself/i.test(message)) return 'You can’t book a session with yourself.';
    if (/meeting url/i.test(message)) return 'Enter a meeting link that starts with https:// (for example a Teams or Zoom link).';
    if (/room or location/i.test(message)) return 'Enter the room or place where you will meet.';
    const text = message.replace(/^invalid booking:\s*/i, '');
    if (text) return text.charAt(0).toUpperCase() + text.slice(1);
  }
  if (error instanceof ApiError && error.status === 404) return 'This tutor or session isn’t available any more.';
  return errorMessage(error);
}

/** Status in words for the person viewing the session. */
export const STATUS_LABEL: Record<SessionStatus, string> = {
  REQUESTED: 'Waiting for tutor',
  ACCEPTED: 'Confirmed',
  DECLINED: 'Declined',
  EXPIRED: 'Expired (no answer)',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
  NO_SHOW: 'No-show',
};


/** The status in words for whoever is looking: a tutor is waited on, a student waits. */
export function statusLabel(session: { status: SessionStatus; viewer_role?: 'STUDENT' | 'TUTOR' }): string {
  if (session.status === 'REQUESTED' && session.viewer_role === 'TUTOR') return 'Awaiting your response';
  return STATUS_LABEL[session.status] ?? session.status;
}

/** Only http(s) links become clickable; anything else (e.g. "javascript:") is shown as text. */
export function isWebLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}
