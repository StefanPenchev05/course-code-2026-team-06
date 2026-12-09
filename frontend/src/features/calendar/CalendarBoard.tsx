import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, SelectField } from '../../shared/ui';
import { browserTimeZone } from '../../shared/utils/datetime';
import { Agenda, MonthGrid } from './CalendarDays';
import { addDays, calendarViews, dayKey, daysIn, monthName, moveDate, rangeFor, startOfDay, titleFor, type CalendarView, type DateRange } from './dates';
import { categoryLabels, type CalendarCategory, type CalendarEvent } from './events';
import { Timeline } from './Timeline';
import './calendar.css';

export function useCalendar(initialDate?: Date) {
  const [date, setDate] = useState(() => startOfDay(initialDate ?? new Date()));
  const [view, setView] = useState<CalendarView>(() => window.matchMedia?.('(max-width: 640px)').matches ? 'Day' : 'Week');
  const range = useMemo(() => rangeFor(date, view), [date, view]);
  return { date, setDate, view, setView, range };
}

interface BoardProps<T extends CalendarEvent> {
  calendar: ReturnType<typeof useCalendar>;
  heading: string;
  links?: ReactNode;
  action?: ReactNode;
  filters?: ReactNode;
  notices?: ReactNode;
  events: readonly T[];
  onEvent: (entry: T) => void;
  onRange?: (range: DateRange) => void;
  onEdit?: (entry: T, range: DateRange) => void;
  canSelect?: (start: Date) => boolean;
}

export function CalendarBoard<T extends CalendarEvent>({ calendar, heading, links, action, filters, notices, events, onEvent, onRange, onEdit, canSelect }: BoardProps<T>) {
  const { date, setDate, view, setView, range } = calendar;
  const [now, setNow] = useState(() => new Date());
  const [hidden, setHidden] = useState<CalendarCategory[]>([]);
  const [miniDate, setMiniDate] = useState<{ base: string; date: Date } | null>(null);
  const base = dayKey(date);
  const mini = miniDate?.base === base ? miniDate.date : date;
  const shown = events.filter((event) => !hidden.includes(event.category));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  function openDay(day: Date) {
    setDate(day);
    setView('Day');
  }

  return (
    <section className="calendar-page page">
      <header className="calendar-heading">
        <div><h1>{heading}</h1>{links}</div>
        {action}
      </header>
      <div className="calendar-layout">
        <aside className="calendar-sidebar" aria-label="Calendar navigation and filters">
          <div className="calendar-sidebar__month">
            <div className="calendar-mini-controls">
              <strong>{monthName.format(mini)}</strong>
              <button type="button" className="calendar-arrow" aria-label="Previous month in date picker"
                onClick={() => setMiniDate({ base, date: moveDate(mini, 'Month', -1) })}>‹</button>
              <button type="button" className="calendar-arrow" aria-label="Next month in date picker"
                onClick={() => setMiniDate({ base, date: moveDate(mini, 'Month', 1) })}>›</button>
            </div>
            <MonthGrid month={mini} range={rangeFor(mini, 'Month')} selected={date} today={now} mini events={[]} onDay={setDate} />
          </div>
          <details className="calendar-filters" open>
            <summary>Calendar filters</summary>
            {filters}
            <fieldset>
              <legend>Show on calendar</legend>
              {(Object.entries(categoryLabels) as [CalendarCategory, string][]).map(([category, label]) => (
                <label key={category} className="calendar-filter">
                  <input type="checkbox" checked={!hidden.includes(category)}
                    onChange={(event) => setHidden((previous) => event.target.checked ? previous.filter((item) => item !== category) : [...previous, category])} />
                  <i className="calendar-swatch" data-category={category} aria-hidden="true" />{label}
                </label>
              ))}
            </fieldset>
          </details>
        </aside>
        <div className="calendar-workspace">
          <div className="calendar-toolbar">
            <div className="calendar-toolbar__nav">
              <Button variant="secondary" onClick={() => setDate(startOfDay(new Date()))}>Today</Button>
              <button type="button" className="calendar-arrow" aria-label="Previous date range" onClick={() => setDate(moveDate(date, view, -1))}>‹</button>
              <button type="button" className="calendar-arrow" aria-label="Next date range" onClick={() => setDate(moveDate(date, view, 1))}>›</button>
            </div>
            <h2 aria-live="polite">{titleFor(date, view, range)}</h2>
            <SelectField className="calendar-view" label="Calendar view" name="view" value={view} onChange={(event) => setView(event.target.value as CalendarView)}>
              {calendarViews.map((item) => <option key={item}>{item}</option>)}
            </SelectField>
          </div>
          <div className="calendar-caption">
            <span>{browserTimeZone()}</span>
            {onRange && (view === 'Day' || view === 'Week') && <span>Use arrow keys to move and Shift with an arrow to extend a selection.</span>}
          </div>
          {notices}
          {view === 'Month' && (
            <MonthGrid month={date} range={range} selected={date} today={now} events={shown} onDay={openDay} onEvent={onEvent} />
          )}
          {view === 'Agenda' && <Agenda range={range} events={shown} onEvent={onEvent} />}
          {(view === 'Day' || view === 'Week') && (
            <Timeline days={view === 'Day' ? [range.from] : daysIn(range)} now={now} events={shown} onDay={openDay}
              onEvent={onEvent} onRange={onRange} onEdit={onEdit} canSelect={canSelect} />
          )}
        </div>
      </div>
    </section>
  );
}

export function defaultAvailability(date: Date, now = new Date()): Date {
  const workday = startOfDay(date);
  workday.setHours(9);
  if (workday > now) return workday;
  const tomorrow = addDays(startOfDay(now), 1);
  tomorrow.setHours(9);
  return tomorrow;
}
