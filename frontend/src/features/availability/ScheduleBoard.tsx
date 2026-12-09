import { useEffect, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../shared/ui';
import { browserTimeZone, type TimeWindow } from '../../shared/utils/datetime';
import { shiftDate, localDayStart } from './calendarDates';

export interface CalendarEvent extends TimeWindow {
  target: string;
  label: string;
  detail: string;
  category: 'available' | 'requested' | 'confirmed' | 'inactive';
}

interface Props {
  events: CalendarEvent[];
  timeZone?: string;
  /** A coordinator's server query already navigates by week. */
  fixedStart?: string;
  bounds?: { from: Date; to: Date };
}

interface Segment {
  event: CalendarEvent;
  start: number;
  end: number;
  lane: number;
  lanes: number;
}

/** Partition each connected group of overlapping intervals into independent visible lanes. */
function arrangeSegments(items: Segment[]) {
  const sorted = items.sort((a, b) => a.start - b.start || b.end - a.end);
  let group: Segment[] = [];
  let ends: number[] = [];
  function finish() {
    for (const item of group) item.lanes = ends.length;
    group = [];
    ends = [];
  }
  for (const item of sorted) {
    if (ends.length && ends.every((end) => end <= item.start)) finish();
    const free = ends.findIndex((end) => end <= item.start);
    item.lane = free < 0 ? ends.length : free;
    ends[item.lane] = item.end;
    group.push(item);
  }
  finish();
  return sorted;
}

export function ScheduleBoard({ events, timeZone = browserTimeZone(), fixedStart, bounds }: Props) {
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const localTime = new Intl.DateTimeFormat(undefined, {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  const label = (key: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(new Date(key + 'T12:00Z'));
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const nextMinute = window.setTimeout(() => setNow(new Date()), 60000 - (Date.now() % 60000));
    return () => window.clearTimeout(nextMinute);
  }, [now]);
  const today = dayKey.format(now);
  const nearest = events.map((e) => dayKey.format(new Date(e.starts_at))).sort();
  const [picked, setPicked] = useState('');
  const [view, setView] = useState(() => (window.matchMedia?.('(max-width: 650px)').matches ? 'day' : 'week'));
  const min = fixedStart || (bounds && dayKey.format(bounds.from));
  const max = fixedStart ? shiftDate(fixedStart, 6) : bounds && dayKey.format(new Date(+bounds.to - 1));
  const clamp = (key: string) => (min && key < min ? min : max && key > max ? max : key);
  const date = clamp(
    picked ||
      (fixedStart && (today >= fixedStart && today <= shiftDate(fixedStart, 6) ? today : fixedStart)) ||
      nearest.find((d) => d >= today) ||
      nearest.at(-1) ||
      today,
  );
  const monday = shiftDate(date, -((new Date(date + 'T12:00Z').getUTCDay() + 6) % 7));
  const first = view === 'day' ? date : fixedStart || monday;
  const dates = Array.from({ length: view === 'day' ? 1 : 7 }, (_, i) => shiftDate(first, i));
  const minutes = (instant: Date) => {
    const [h, m] = clock.format(instant).split(':').map(Number);
    return h * 60 + m;
  };
  const segments = dates.map((key) =>
    arrangeSegments(
      events.flatMap((event) => {
        const start = new Date(event.starts_at),
          end = new Date(event.ends_at);
        if (dayKey.format(start) > key || dayKey.format(new Date(+end - 1)) < key) return [];
        return [
          {
            event,
            start: dayKey.format(start) < key ? 0 : minutes(start),
            end: dayKey.format(end) > key ? 1440 : minutes(end),
            lane: 0,
            lanes: 1,
          },
        ];
      }),
    ),
  );
  const all = segments.flat();
  const low = all.length ? Math.floor(Math.min(...all.map((x) => Math.min(x.start, x.end))) / 60) : 8;
  const high = Math.min(
    24,
    Math.max(low + 1, all.length ? Math.ceil(Math.max(...all.map((x) => Math.max(x.start, x.end))) / 60) : 18),
  );
  const hours = Array.from({ length: high - low }, (_, i) => low + i);
  function open(event: CalendarEvent) {
    const target = document.getElementById(event.target);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'center' });
  }
  function change(days: number) {
    setPicked(clamp(shiftDate(date, days)));
  }
  const last = dates[dates.length - 1];
  return (
    <section className="schedule-board" aria-label="Schedule calendar">
      <div className="board-tools">
        <div>
          <strong aria-live="polite">
            {label(first, {
              month: 'short',
              day: 'numeric',
              year: first.slice(0, 4) !== last.slice(0, 4) ? 'numeric' : undefined,
            })}
            {last !== first && ' – ' + label(last, { month: 'short', day: 'numeric' })}, {last.slice(0, 4)}
          </strong>
          <small>{timeZone}</small>
        </div>
        {!fixedStart && (
          <div className="calendar-nav">
            <Button
              size="icon"
              variant="outline"
              aria-label="Previous period"
              disabled={!!min && first <= min}
              onClick={() => change(-dates.length)}
            >
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="small" disabled={clamp(today) !== today} onClick={() => setPicked(today)}>
              Today
            </Button>
            <Button
              size="icon"
              variant="outline"
              aria-label="Next period"
              disabled={!!max && last >= max}
              onClick={() => change(dates.length)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
        <label>
          Calendar view{' '}
          <select value={view} onChange={(e) => setView(e.target.value)}>
            <option value="day">Day</option>
            <option value="week">Week</option>
          </select>
        </label>
        {(!fixedStart || view === 'day') && (
          <input
            aria-label="Calendar date"
            type="date"
            value={date}
            min={min}
            max={max}
            onChange={(e) => {
              if (e.target.value) setPicked(e.target.value);
            }}
          />
        )}
      </div>
      <div className="board-viewport" role="region" aria-label="Schedule time grid" tabIndex={0}>
        <div
          className={'time-board board-' + view}
          style={{ '--columns': dates.length, '--hours': hours.length } as CSSProperties}
        >
          <div className="board-corner">Time</div>
          {dates.map((d) => (
            <Button
              variant="calendar"
              className="board-date"
              aria-current={d === today ? 'date' : undefined}
              aria-pressed={d === date}
              disabled={clamp(d) !== d}
              key={d}
              title={'Show ' + label(d, { weekday: 'long', month: 'long', day: 'numeric' })}
              onClick={() => {
                setPicked(d);
                setView('day');
              }}
            >
              {label(d, { weekday: 'short' })} <b>{label(d, { day: 'numeric' })}</b>
              {d === today && <small>Today</small>}
            </Button>
          ))}
          <div className="board-axis">
            {hours.map((h) => (
              <span key={h}>{String(h).padStart(2, '0')}:00</span>
            ))}
          </div>
          {segments.map((items, index) => {
            // On clock-change days an hour may repeat or disappear. Use exact offset-labelled times in order.
            const probe = new Date(dates[index] + 'T12:00Z');
            const offset = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' });
            const offsetAt = (t: number) => offset.formatToParts(t).find((part) => part.type === 'timeZoneName')?.value;
            const key = dates[index];
            const nearChange = offsetAt(+probe - 36 * 3600000) !== offsetAt(+probe + 36 * 3600000);
            const transition =
              nearChange &&
              offsetAt(localDayStart(key, dayKey)) !== offsetAt(localDayStart(shiftDate(key, 1), dayKey) - 1);
            const minute = minutes(now);
            if (transition) items.sort((a, b) => Date.parse(a.event.starts_at) - Date.parse(b.event.starts_at));
            return (
              <div key={dates[index]} className={'board-column' + (transition ? ' offset-day' : '')}>
                {key === today && !transition && minute >= low * 60 && minute < high * 60 && (
                  <time
                    className="board-now"
                    dateTime={now.toISOString()}
                    style={{ top: ((minute - low * 60) / (hours.length * 60)) * 100 + '%' }}
                  >
                    <span>Now {clock.format(now)}</span>
                  </time>
                )}
                {transition && <small>Clock change · local times</small>}
                {!items.length && (
                  <span className="board-empty">{clamp(key) === key ? 'No listed entries' : 'Outside range'}</span>
                )}
                {items.map(({ event, start, end, lane, lanes }) => {
                  const time =
                    localTime.format(new Date(event.starts_at)) + ' – ' + localTime.format(new Date(event.ends_at));
                  const style = transition
                    ? undefined
                    : {
                        top: ((start - low * 60) / (hours.length * 60)) * 100 + '%',
                        height: ((end - start) / (hours.length * 60)) * 100 + '%',
                        left: (lane / lanes) * 100 + '%',
                        width: 100 / lanes + '%',
                      };
                  return (
                    <Button
                      variant="calendar"
                      className={'board-event cal-' + event.category}
                      key={event.target}
                      style={style}
                      onClick={() => open(event)}
                      title={event.label + ' · ' + time + ' · ' + event.detail}
                      aria-description={time}
                    >
                      <strong>{event.label}</strong>
                      <span>
                        {start === 0 ? '00:00' : clock.format(new Date(event.starts_at))}–
                        {end === 1440 ? '24:00' : clock.format(new Date(event.ends_at))}
                      </span>
                      <small>{event.detail}</small>
                    </Button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <span className="calendar-footnote">Select an entry for its details below.</span>
    </section>
  );
}
