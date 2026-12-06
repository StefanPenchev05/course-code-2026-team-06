import { describe, expect, it } from 'vitest';
import { testPolicy } from '../../test/policy';
import { daysText, hoursText, parsePolicy } from './rules';

describe('parsePolicy', () => {
  it('accepts the published rules', () => {
    expect(parsePolicy(JSON.parse(JSON.stringify(testPolicy)))).toEqual(testPolicy);
  });

  it('refuses incomplete or wrong rules', () => {
    const copy = () => JSON.parse(JSON.stringify(testPolicy)) as Record<string, Record<string, unknown>>;
    const missing = copy();
    delete missing.booking.min_notice_hours;
    const text = copy();
    text.feedback.max_rating = '5';
    const fraction = copy();
    fraction.attendance.no_show_report_hours = 1.5;
    const empty = copy();
    empty.booking.session_minutes = [];
    for (const data of [undefined, null, [], {}, missing, text, fraction, empty]) {
      expect(() => parsePolicy(data)).toThrow(/rules from the server/);
    }
  });
});

describe('hoursText', () => {
  it('writes hours like the server', () => {
    expect(hoursText(1)).toBe('1 hour');
    expect(hoursText(3)).toBe('3 hours');
    expect(hoursText(24)).toBe('24 hours');
    expect(hoursText(168)).toBe('7 days');
    expect(daysText(1)).toBe('1 day');
    expect(daysText(7)).toBe('7 days');
  });
});
