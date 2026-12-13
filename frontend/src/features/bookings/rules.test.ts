import { describe, expect, it } from 'vitest';
import { ApiError } from '../../shared/api/client';
import { testPolicy } from '../../test/policy';
import {
  bookingError,
  cancellationClosed,
  firstBookableTime,
  hasEnded,
  isLateCancellation,
  isWebLink,
  PURPOSES,
  purposeMinutes,
  startOptions,
  validMeetingLink,
} from './rules';

const iso = (date: Date) => date.toISOString();
const booking = testPolicy.booking;

describe('purposes', () => {
  it('take their lengths from the policy: introductions their own, everything else the rest', () => {
    expect(purposeMinutes('INTRODUCTION', booking)).toEqual([30]);
    for (const purpose of PURPOSES.filter((p) => p.value !== 'INTRODUCTION')) expect(purposeMinutes(purpose.value, booking)).toEqual([60, 90, 120]);
    expect(purposeMinutes('HOMEWORK', { ...booking, session_minutes: [45] })).toEqual([45]);
  });
});

describe('startOptions', () => {
  const now = new Date('2030-01-07T08:00:00Z');

  it('offers half-hour starts where the whole session fits', () => {
    const window = { starts_at: '2030-01-08T09:00:00Z', ends_at: '2030-01-08T11:00:00Z' };
    expect(startOptions(window, 60, booking, now).map(iso)).toEqual([
      '2030-01-08T09:00:00.000Z',
      '2030-01-08T09:30:00.000Z',
      '2030-01-08T10:00:00.000Z',
    ]);
    expect(startOptions(window, 120, booking, now).map(iso)).toEqual(['2030-01-08T09:00:00.000Z']);
    expect(startOptions(window, 30, booking, now)).toHaveLength(4);
  });

  it('starts on the next half hour inside an oddly aligned window', () => {
    const window = { starts_at: '2030-01-08T09:10:00Z', ends_at: '2030-01-08T10:40:00Z' };
    expect(startOptions(window, 60, booking, now).map(iso)).toEqual(['2030-01-08T09:30:00.000Z']);
  });

  it('keeps the minimum notice of the policy', () => {
    const window = { starts_at: '2030-01-07T09:00:00Z', ends_at: '2030-01-07T14:00:00Z' };
    // now 08:00, 3 hours → earliest 11:05 → first half hour 11:30
    expect(startOptions(window, 60, booking, now)[0].toISOString()).toBe('2030-01-07T11:30:00.000Z');
    // 4 hours → earliest 12:05 → first half hour 12:30
    expect(startOptions(window, 60, { ...booking, min_notice_hours: 4 }, now)[0].toISOString()).toBe('2030-01-07T12:30:00.000Z');
  });

  it('follows the start grid of the policy (D22)', () => {
    const window = { starts_at: '2030-01-08T09:00:00Z', ends_at: '2030-01-08T12:00:00Z' };
    expect(startOptions(window, 60, { ...booking, start_step_minutes: 60 }, now).map(iso)).toEqual([
      '2030-01-08T09:00:00.000Z',
      '2030-01-08T10:00:00.000Z',
      '2030-01-08T11:00:00.000Z',
    ]);
  });

  it('offers nothing when the session no longer fits', () => {
    expect(startOptions({ starts_at: '2030-01-07T09:00:00Z', ends_at: '2030-01-07T11:00:00Z' }, 60, booking, now)).toEqual([]);
  });
});

describe('firstBookableTime', () => {
  const now = new Date('2030-01-07T08:00:00Z');
  const slot = (starts_at: string, ends_at: string) => ({ starts_at, ends_at, allowed_mode: 'ONLINE' as const });

  it('starts where the booking form would start: after the minimum notice, on the half hour', () => {
    // Free from 09:00, but the notice (3 hours and the margin) allows 11:30 at the earliest.
    expect(firstBookableTime([slot('2030-01-07T09:00:00Z', '2030-01-07T14:00:00Z')], booking, now)).toEqual(
      slot('2030-01-07T11:30:00.000Z', '2030-01-07T14:00:00Z'),
    );
  });

  it('skips free time where not even the shortest session fits after the notice', () => {
    const early = slot('2030-01-07T09:00:00Z', '2030-01-07T11:40:00Z'); // 11:30–11:40 is too short
    const later = slot('2030-01-08T10:00:00Z', '2030-01-08T10:30:00Z'); // exactly one introduction
    expect(firstBookableTime([early, later], booking, now)).toEqual(slot('2030-01-08T10:00:00.000Z', '2030-01-08T10:30:00Z'));
    expect(firstBookableTime([early], booking, now)).toBeNull();
    expect(firstBookableTime([], booking, now)).toBeNull();
  });

  it('takes the earliest start whatever the order of the list', () => {
    const tomorrow = slot('2030-01-08T09:00:00Z', '2030-01-08T12:00:00Z');
    const today = slot('2030-01-07T15:00:00Z', '2030-01-07T16:00:00Z');
    expect(firstBookableTime([tomorrow, today], booking, now)?.starts_at).toBe('2030-01-07T15:00:00.000Z');
  });

  it('uses the shortest length of the policy', () => {
    const half = slot('2030-01-08T09:00:00Z', '2030-01-08T09:30:00Z');
    expect(firstBookableTime([half], { ...booking, introduction_minutes: [45] }, now)).toBeNull();
  });
});

describe('isLateCancellation', () => {
  const now = new Date('2030-01-07T12:00:00Z');
  it('is late below the limit, not at exactly the limit', () => {
    expect(isLateCancellation('2030-01-08T11:59:00Z', booking, now)).toBe(true);
    expect(isLateCancellation('2030-01-08T12:00:00Z', booking, now)).toBe(false);
    expect(isLateCancellation('2030-01-08T12:00:00Z', { late_cancellation_hours: 48 }, now)).toBe(true);
  });
});

describe('cancellationClosed', () => {
  const start = '2030-01-08T12:00:00Z';
  it('allows cancelling up to and including the start, not after it (D14)', () => {
    expect(cancellationClosed(start, new Date('2030-01-08T11:59:59Z'))).toBe(false);
    expect(cancellationClosed(start, new Date(start))).toBe(false);
    expect(cancellationClosed(start, new Date('2030-01-08T12:00:01Z'))).toBe(true);
  });
});

describe('bookingError', () => {
  it('explains a refused cancellation after the start', () => {
    expect(bookingError(new ApiError(409, 'session cannot make this transition: the session has already started'))).toMatch(
      /already started.*report a no-show/,
    );
  });

  it('explains overlaps and deadlines in plain words', () => {
    expect(bookingError(new ApiError(409, 'a participant already has a reservation in this interval'))).toMatch(/already have a session/);
    expect(bookingError(new ApiError(409, 'the session request has expired'))).toMatch(/expired/);
    expect(bookingError(new ApiError(422, 'invalid booking: booking requires at least 3 hours of notice'))).toBe(
      'Sessions must be booked at least 3 hours in advance. Choose a later time.',
    );
    expect(bookingError(new ApiError(422, 'invalid booking: session time and mode must fit the window and semester'))).toMatch(
      /no longer free/,
    );
    expect(bookingError(new ApiError(409, 'session cannot make this transition'))).toMatch(/changed in the meantime/);
  });
});

describe('isWebLink', () => {
  it('only accepts http and https', () => {
    expect(isWebLink('https://meet.example/abc')).toBe(true);
    expect(isWebLink('javascript:alert(1)')).toBe(false);
    expect(isWebLink('Room B-203')).toBe(false);
  });
});

describe('validMeetingLink', () => {
  it('follows the backend rule: http(s), a host, no spaces, no user info', () => {
    expect(validMeetingLink('https://teams.example/meet/123')).toBe(true);
    expect(validMeetingLink('teams.example/meet')).toBe(false);
    expect(validMeetingLink('https://user:pw@meet.example')).toBe(false);
    expect(validMeetingLink('https://meet.example/a b')).toBe(false);
    expect(validMeetingLink('ftp://meet.example')).toBe(false);
  });
});

describe('hasEnded', () => {
  it('allows completion from the scheduled end on', () => {
    const now = new Date('2030-01-07T12:00:00Z');
    expect(hasEnded('2030-01-07T12:00:00Z', now)).toBe(true);
    expect(hasEnded('2030-01-07T12:00:01Z', now)).toBe(false);
  });
});
