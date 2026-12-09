import { describe, expect, it } from 'vitest';
import { addDays, atMinute, dayKey, daysIn, moveDate, rangeFor, startOfDay } from './dates';
import { positionEvents, type CalendarEvent } from './events';

const day = startOfDay(new Date(2028, 1, 29));

function entry(key: string, start: number, end: number): CalendarEvent {
  return { key, title: key, category: 'confirmed', status: 'Confirmed', start: atMinute(day, start), end: atMinute(day, end) };
}

describe('calendar date ranges', () => {
  it('starts on Monday and includes the leap day and adjacent month dates', () => {
    const week = rangeFor(day, 'Week');
    expect(dayKey(week.from)).toBe('2028-02-28');
    expect(dayKey(week.to)).toBe('2028-03-06');
    const month = daysIn(rangeFor(day, 'Month')).map(dayKey);
    expect(month[0]).toBe('2028-01-31');
    expect(month.at(-1)).toBe('2028-03-05');
    expect(month).toContain('2028-02-29');
    expect(month.length % 7).toBe(0);
  });

  it('changes by one date, week, month or agenda window as appropriate', () => {
    expect(dayKey(moveDate(day, 'Day', 1))).toBe('2028-03-01');
    expect(dayKey(moveDate(day, 'Week', -1))).toBe('2028-02-22');
    expect(dayKey(moveDate(day, 'Month', 1))).toBe('2028-03-01');
    expect(dayKey(moveDate(day, 'Agenda', 1))).toBe('2028-03-14');
  });
});

describe('timed event positioning', () => {
  it('positions exact minutes and packs overlapping events into adjacent lanes', () => {
    const result = positionEvents([entry('A', 485, 565), entry('B', 500, 530), entry('C', 530, 590), entry('D', 590, 625)], day);
    expect(result.map(({ top, length, lane, lanes }) => [top, length, lane, lanes])).toEqual([
      [485, 80, 0, 2], [500, 30, 1, 2], [530, 60, 1, 2], [590, 35, 0, 1],
    ]);
  });

  it('clips an event at both midnight boundaries and excludes adjacent events', () => {
    const end = (+addDays(day, 1) - +day) / 60_000;
    const items = positionEvents([entry('adjacent', -10, 0), entry('overnight', -30, end + 5), entry('tomorrow', end, end + 9)], day);
    expect(items.map(({ event, top, length }) => [event.key, top, length])).toEqual([['overnight', 0, end]]);
  });
});
