import { useState, type ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import { groupByDay, type DayGroup, type TimeWindow } from '../../shared/utils/datetime';

/** Calendar arithmetic uses civil dates; time labels and day boundaries use the supplied IANA zone. */
function shift(date: string, days: number) {
  const utc = new Date(date + 'T12:00:00Z');
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

interface Props<T extends TimeWindow> {
  windows: T[];
  timeZone: string;
  children: (day: DayGroup<T>) => ReactNode;
}

export function WindowCalendar<T extends TimeWindow>({ windows, timeZone, children }: Props<T>) {
  const groups = groupByDay(windows, timeZone);
  const [view, setView] = useState('agenda');
  const [selected, setSelected] = useState('');
  const first = groups[0]?.key ?? '';
  const last = groups.at(-1)?.key ?? '';
  const date = selected >= first && selected <= last ? selected : first;
  if (!date) return null;
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const daysByKey = new Map(groups.map((day) => [day.key, day]));
  const span = view === 'week' ? 7 : 1;
  const dates = Array.from({ length: span }, (_, index) => shift(date, index));
  const label = (key: string) =>
    new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(
      new Date(key + 'T12:00:00Z'),
    );
  return (
    <div className="schedule-calendar">
      <div className="calendar-bar">
        <CalendarDays size={20} aria-hidden="true" />
        <label>
          Calendar view{' '}
          <select value={view} onChange={(event) => setView(event.target.value)}>
            <option value="agenda">Agenda</option>
            <option value="week">Week</option>
            <option value="day">Day</option>
          </select>
        </label>
        {view !== 'agenda' && (
          <>
            <button
              type="button"
              className="button button--secondary"
              disabled={date <= first}
              onClick={() => setSelected(shift(date, -span) < first ? first : shift(date, -span))}
            >
              Earlier
            </button>
            {today >= first && today <= last && (
              <button type="button" className="button button--secondary" onClick={() => setSelected(today)}>
                Today
              </button>
            )}
            <input
              aria-label="Calendar date"
              type="date"
              min={first}
              max={last}
              value={date}
              onChange={(event) => setSelected(event.target.value)}
            />
            <button
              type="button"
              className="button button--secondary"
              disabled={shift(date, span) > last}
              onClick={() => setSelected(shift(date, span))}
            >
              Later
            </button>
          </>
        )}
      </div>
      {view === 'week' && (
        <p className="calendar-range" aria-live="polite">
          {label(date)} – {label(dates[dates.length - 1])}
        </p>
      )}
      <div className={'day-list calendar-' + view}>
        {(view === 'agenda' ? groups.map((day) => day.key) : dates).map((key) => {
          const group = daysByKey.get(key);
          const isSelected = view !== 'agenda' && key === date;
          return (
            <div
              key={key}
              className="calendar-date"
              data-selected={isSelected || undefined}
              aria-current={key === today ? 'date' : undefined}
            >
              {(key === today || isSelected) && (
                <span className="calendar-caption">
                  {[key === today && 'Today', isSelected && 'Selected day'].filter(Boolean).join(' · ')}
                </span>
              )}
              {group ? (
                children(group)
              ) : (
                <div className="day">
                  <h3>{label(key)}</h3>
                  <p className="muted">No listed times</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
