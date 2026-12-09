export const MINUTE = 60_000;
export const INTERVAL = 30;
export const calendarViews = ['Day', 'Week', 'Month', 'Agenda'] as const;
export type CalendarView = (typeof calendarViews)[number];

export interface DateRange {
  from: Date;
  to: Date;
}

export function startOfDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

export function addDays(date: Date, count: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + count);
  return next;
}

export function startOfWeek(date: Date): Date {
  return startOfDay(addDays(date, -((date.getDay() + 6) % 7)));
}

function startOfMonth(date: Date, offset = 0): Date {
  const month = startOfDay(date);
  month.setDate(1);
  month.setMonth(month.getMonth() + offset);
  return startOfDay(month);
}

export function rangeFor(date: Date, view: CalendarView): DateRange {
  if (view === 'Month') {
    const next = startOfMonth(date, 1);
    return { from: startOfWeek(startOfMonth(date)), to: startOfWeek(addDays(next, 6)) };
  }
  const from = view === 'Week' ? startOfWeek(date) : startOfDay(date);
  return { from, to: startOfDay(addDays(from, view === 'Week' ? 7 : view === 'Agenda' ? 14 : 1)) };
}

export function moveDate(date: Date, view: CalendarView, direction: -1 | 1): Date {
  if (view === 'Month') return startOfMonth(date, direction);
  return addDays(date, direction * (view === 'Week' ? 7 : view === 'Agenda' ? 14 : 1));
}

export function daysIn({ from, to }: DateRange): Date[] {
  const days: Date[] = [];
  for (let day = from; day < to; day = startOfDay(addDays(day, 1))) days.push(day);
  return days;
}

export const fullDay = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
export const shortDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
export const weekDay = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
export const monthName = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
export const clockTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
export const zonedTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

export function titleFor(date: Date, view: CalendarView, range: DateRange): string {
  if (view === 'Month') return monthName.format(date);
  if (view === 'Day') return fullDay.format(date);
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).formatRange(range.from, addDays(range.to, -1));
}

const pad = (part: number) => String(part).padStart(2, '0');

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function inputTime(date: Date): string {
  return `${dayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A local time may have zero or two matches during a clock change. */
export function resolveInputTime(value: string, original?: Date): Date | null {
  if (original && inputTime(original) === value) return original;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const guess = new Date(value);
  if (!Number.isFinite(+guess)) return null;
  const clockAsUTC = Date.parse(`${value}Z`);
  const offsets = new Set([addDays(guess, -1).getTimezoneOffset(), guess.getTimezoneOffset(), addDays(guess, 1).getTimezoneOffset()]);
  const matches = [...offsets]
    .map((offset) => new Date(clockAsUTC + offset * MINUTE))
    .filter((date) => inputTime(date) === value);
  return matches.length === 1 ? matches[0] : null;
}

export function atMinute(day: Date, minute: number): Date {
  return new Date(+day + minute * MINUTE);
}

export function minutesInDay(day: Date): number {
  return (+startOfDay(addDays(day, 1)) - +day) / MINUTE;
}

export function nextInterval(now: Date): Date {
  return atMinute(startOfDay(now), (Math.floor((+now - +startOfDay(now)) / (MINUTE * INTERVAL)) + 1) * INTERVAL);
}

export function defaultAvailability(date: Date, now = new Date()): Date {
  const workday = startOfDay(date);
  workday.setHours(9);
  if (workday > now) return workday;
  const tomorrow = addDays(startOfDay(now), 1);
  tomorrow.setHours(9);
  return tomorrow;
}
