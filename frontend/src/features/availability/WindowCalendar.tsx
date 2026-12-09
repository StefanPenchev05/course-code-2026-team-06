import { useState, type ReactNode } from 'react';
import { Button } from '../../shared/ui';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { groupByDay, type DayGroup, type TimeWindow } from '../../shared/utils/datetime';

import { shiftDate as shift } from './calendarDates';
interface Props<T extends TimeWindow> {
  windows: T[];
  timeZone: string;
  booking?: boolean;
  preferredDate?: string;
  canSelect?: (item: T) => boolean;
  children: (day: DayGroup<T>) => ReactNode;
}

export function WindowCalendar<T extends TimeWindow>({
  windows,
  timeZone,
  children,
  booking = false,
  preferredDate,
  canSelect,
}: Props<T>) {
  const groups = groupByDay(windows, timeZone);
  const [view, setView] = useState(booking ? 'day' : 'agenda');
  const [selected, setSelected] = useState('');
  const first = groups[0]?.key ?? '';
  const last = groups.at(-1)?.key ?? '';
  const date = selected >= first && selected <= last ? selected : preferredDate || first;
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
          <div className="calendar-nav">
            <Button
              variant="outline"
              size="icon"
              aria-label="Earlier"
              title="Previous period"
              disabled={date <= first}
              onClick={() => setSelected(shift(date, -span) < first ? first : shift(date, -span))}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            {today >= first && today <= last && (
              <Button variant="outline" onClick={() => setSelected(today)}>
                Today
              </Button>
            )}
            <input
              aria-label="Calendar date"
              type="date"
              min={first}
              max={last}
              value={date}
              onChange={(event) => setSelected(event.target.value)}
            />
            <Button
              variant="outline"
              size="icon"
              aria-label="Later"
              title="Next period"
              disabled={shift(date, span) > last}
              onClick={() => setSelected(shift(date, span))}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      {view === 'week' && (
        <p className="calendar-range" aria-live="polite">
          {label(date)} – {label(dates[dates.length - 1])}
        </p>
      )}
      {booking && view === 'day' && (
        <div className="booking-date-strip" role="group" aria-label="Choose a day">
          {Array.from({ length: 7 }, (_, i) =>
            shift(shift(date, -((new Date(date + 'T12:00Z').getUTCDay() + 6) % 7)), i),
          ).map((key) => {
            const day = daysByKey.get(key);
            const available = !!day && (!canSelect || day.items.some(canSelect));
            return (
              <Button
                variant="calendar"
                key={key}
                disabled={key < first || key > last}
                aria-pressed={key === date}
                aria-current={key === today ? 'date' : undefined}
                aria-description={label(key) + (available ? ', free times listed' : ', no listed times')}
                onClick={() => setSelected(key)}
              >
                <span>
                  {key === today
                    ? 'Today'
                    : new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', weekday: 'short' }).format(
                        new Date(key + 'T12:00Z'),
                      )}
                </span>
                <strong>{Number(key.slice(-2))}</strong>
                <small>{available ? 'Free' : '—'}</small>
              </Button>
            );
          })}
        </div>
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
