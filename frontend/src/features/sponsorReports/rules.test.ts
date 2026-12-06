import { describe, expect, it } from 'vitest';
import { ApiError } from '../../shared/api/client';
import { acknowledgement, averageText, createError, formatDay, periodText, reportNote, sponsorLabel, sponsorNames } from './rules';

describe('acknowledgement', () => {
  it('thanks every active sponsor in one plain sentence', () => {
    expect(acknowledgement([])).toBe('');
    expect(acknowledgement(['  '])).toBe('');
    expect(acknowledgement(['Acme Foundation'])).toBe('Tutti is supported by Acme Foundation.');
    expect(acknowledgement(['Acme Foundation', 'City Bank'])).toBe('Tutti is supported by Acme Foundation and City Bank.');
    expect(acknowledgement(['A', ' B ', 'C'])).toBe('Tutti is supported by A, B and C.');
  });

  it('ignores anything that is not a list of names', () => {
    expect(sponsorNames(undefined)).toEqual([]);
    expect(sponsorNames({ name: 'Acme' })).toEqual([]);
    expect(sponsorNames([{ name: 'Acme' }, { name: 3 }, null, 'x', { id: '1' }])).toEqual(['Acme']);
  });
});

describe('report texts', () => {
  it('labels sponsors and shows calendar days without a time zone shift', () => {
    expect(sponsorLabel({ id: '1', name: 'Acme', is_active: true })).toBe('Acme');
    expect(sponsorLabel({ id: '1', name: 'Acme', is_active: false })).toBe('Acme (no longer active)');
    expect(periodText({ period_start: '2026-02-01', period_end: '2026-06-30' })).toBe(`${formatDay('2026-02-01')} – ${formatDay('2026-06-30')}`);
    // A calendar day stays the same day whatever the browser's time zone.
    expect(formatDay('2026-02-01')).toMatch(/\b1\b/);
    expect(formatDay('2026-02-01')).not.toMatch(/31/);
    expect(formatDay('2026-06-30')).toMatch(/\b30\b/);
  });

  it('explains hidden figures like the CSV file', () => {
    expect(reportNote({ figures_hidden: true, average_rating: null }, 5)).toBe('Fewer than 5 people took part, so the figures are hidden.');
    expect(reportNote({ figures_hidden: false, average_rating: null }, 5)).toBe('Fewer than 5 ratings, so the average rating is hidden.');
    expect(reportNote({ figures_hidden: false, average_rating: 4.25 }, 5)).toBeNull();
    expect(reportNote({ figures_hidden: true, average_rating: null }, 8)).toBe('Fewer than 8 people took part, so the figures are hidden.');
    expect(averageText(4.5, 5)).toBe('4.50 / 5');
    expect(averageText(null, 5)).toBe('Hidden');
  });

  it('says what to do when a report cannot be created', () => {
    expect(createError(new ApiError(409, 'a report for this sponsor and semester already exists'))).toMatch(/already exists/);
    expect(createError(new ApiError(422, 'choose a sponsor and a semester that ended at least 7 days ago'))).toBe(
      'Choose a sponsor and a semester that ended at least 7 days ago',
    );
  });
});
