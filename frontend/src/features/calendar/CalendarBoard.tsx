import { useState, type ReactNode } from 'react';
import { Button, Icon, ResponsiveDetails, SelectField } from '../../shared/ui';
import { browserTimeZone } from '../../shared/utils/datetime';
import { Agenda, MonthGrid } from './CalendarDays';
import { calendarViews, dayKey, daysIn, monthName, moveDate, rangeFor, startOfDay, titleFor, type CalendarView, type DateRange } from './dates';
import { categoryLabels, type CalendarCategory, type CalendarEvent } from './events';
import type { useCalendar } from './useCalendar';
import { Timeline } from './Timeline';
import './calendar.css';

interface BoardProps<T extends CalendarEvent> {
  calendar: ReturnType<typeof useCalendar>;
  heading: string;
  links?: ReactNode;
  action?: ReactNode;
  filters?: ReactNode;
  notices?: ReactNode;
  events: readonly T[];
  onEvent: (entry: T, suggestedStart?: Date) => void;
  onRange?: (range: DateRange) => void;
  onEdit?: (entry: T, range: DateRange) => void;
  canSelect?: (start: Date) => boolean;
  markUnpublished?: boolean;
}

export function CalendarBoard<T extends CalendarEvent>({ calendar, heading, links, action, filters, notices, events, onEvent, onRange, onEdit, canSelect, markUnpublished }: BoardProps<T>) {
  const { date, setDate, view, setView, range, now } = calendar;
  const [hidden, setHidden] = useState<CalendarCategory[]>([]);
  const [miniDate, setMiniDate] = useState<{ base: string; date: Date } | null>(null);
  const base = dayKey(date);
  const mini = miniDate?.base === base ? miniDate.date : date;
  const shown = events.filter((event) => !hidden.includes(event.category));

  function openDay(day: Date) {
    setDate(day);
    setView('Day');
  }

  return (
    <section className="calendar-page page">
      <header className="calendar-heading">
        <div><h1>{heading}</h1>{links}</div>
      </header>
      <div className="calendar-layout">
        <aside className="calendar-sidebar" aria-label="Calendar navigation and filters">
          <ResponsiveDetails className="calendar-filters" expandAt="80rem" summary="Calendar filters">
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
          </ResponsiveDetails>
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
            {action}
          </div>
          <div className="calendar-caption">
            <span className="calendar-timezone"><Icon name="clock" />{browserTimeZone()}</span>
            {onRange && (view === 'Day' || view === 'Week') && <span>Use arrow keys to move and Shift with an arrow to extend a selection.</span>}
          </div>
          {notices}
          {view === 'Month' && (
            <MonthGrid month={date} range={range} selected={date} today={now} events={shown} onDay={openDay} onEvent={onEvent} />
          )}
          {view === 'Agenda' && <Agenda range={range} events={shown} onEvent={onEvent} />}
          {(view === 'Day' || view === 'Week') && (
            <Timeline days={view === 'Day' ? [range.from] : daysIn(range)} now={now} events={shown} onDay={openDay}
              onEvent={onEvent} onRange={onRange} onEdit={onEdit} canSelect={canSelect} markUnpublished={markUnpublished} />
          )}
        </div>
      </div>
    </section>
  );
}
