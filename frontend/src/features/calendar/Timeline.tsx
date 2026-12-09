import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { atMinute, clockTime, dayKey, fullDay, INTERVAL, minutesInDay, MINUTE, shortDay, weekDay, zonedTime, type DateRange } from './dates';
import { positionEvents, type CalendarEvent } from './events';

const HOUR_HEIGHT = 56;
const UNIT = HOUR_HEIGHT / 60;

type Gesture<T> = {
  pointer: number;
  x: number;
  y: number;
  index: number;
  minute: number;
  event?: T;
  resize?: boolean;
  moved: boolean;
};

interface TimelineProps<T extends CalendarEvent> {
  days: Date[];
  now: Date;
  events: readonly T[];
  onDay: (date: Date) => void;
  onEvent: (entry: T, suggestedStart?: Date) => void;
  onRange?: (range: DateRange) => void;
  onEdit?: (entry: T, range: DateRange) => void;
  canSelect?: (start: Date) => boolean;
  markUnpublished?: boolean;
}

export function Timeline<T extends CalendarEvent>({ days, now, events, onDay, onEvent, onRange, onEdit, canSelect, markUnpublished }: TimelineProps<T>) {
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture<T> | null>(null);
  const suppressClick = useRef(false);
  const keyboardAnchor = useRef<{ index: number; minute: number } | null>(null);
  const [roving, setRoving] = useState({ index: 0, minute: 480 });
  const [preview, setPreview] = useState<DateRange | null>(null);
  const dayLengths = days.map(minutesInDay);
  const lastMinute = Math.max(1440, ...dayLengths);
  const rangeKey = days.map(dayKey).join(',');
  const today = days.find((day) => dayKey(day) === dayKey(now));
  const commonClock = dayLengths.every((length) => length === 1440);

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 8 * HOUR_HEIGHT - 20;
  }, [rangeKey]);

  function locate(x: number, y: number, fallbackIndex: number, nearest = false) {
    const columns = [...(grid.current?.querySelectorAll<HTMLDivElement>('[data-calendar-column]') ?? [])];
    const hit = columns.findIndex((column) => {
      const area = column.getBoundingClientRect();
      return area.left <= x && x < area.right;
    });
    const index = hit < 0 ? fallbackIndex : hit;
    const rect = columns[index]?.getBoundingClientRect();
    const length = dayLengths[index];
    const intervals = rect ? (y - rect.top) / (UNIT * INTERVAL) : 0;
    const minute = (nearest ? Math.round(intervals) : Math.floor(intervals)) * INTERVAL;
    return { index, minute: Math.max(0, Math.min(minute, length - (nearest ? 0 : INTERVAL))) };
  }

  function rangeBetween(index: number, a: number, b: number): DateRange {
    return { from: atMinute(days[index], Math.min(a, b)), to: atMinute(days[index], Math.max(a, b) + INTERVAL) };
  }

  function dragRange(active: Gesture<T>, x: number, y: number): DateRange | null {
    if (!active.event) {
      const column = grid.current?.querySelectorAll('[data-calendar-column]')[active.index]?.getBoundingClientRect();
      const minute = column ? Math.floor((y - column.top) / (UNIT * INTERVAL)) * INTERVAL : active.minute;
      return rangeBetween(active.index, active.minute, Math.max(0, Math.min(minute, dayLengths[active.index] - INTERVAL)));
    }
    const { index, minute } = locate(x, y, active.index, true);
    const target = atMinute(days[index], minute);
    const step = MINUTE * INTERVAL;
    const offset = Math.round((+atMinute(days[active.index], active.minute) - +(active.resize ? active.event.end : active.event.start)) / step) * step;
    const instant = new Date(+target - offset);
    return active.resize
      ? { from: active.event.start, to: new Date(Math.max(+instant, +active.event.start + INTERVAL * MINUTE)) }
      : { from: instant, to: new Date(+instant + +active.event.end - +active.event.start) };
  }

  function begin(pointer: PointerEvent, index: number, minute: number, event?: T) {
    if (!pointer.isPrimary || pointer.button !== 0) return;
    if (event ? !event.editable || !onEdit : !onRange || canSelect?.(atMinute(days[index], minute)) === false) return;
    keyboardAnchor.current = null;
    setPreview(null);
    suppressClick.current = false;
    gesture.current = {
      pointer: pointer.pointerId, x: pointer.clientX, y: pointer.clientY, index, minute, event,
      resize: pointer.target instanceof Element && Boolean(pointer.target.closest('[data-resize]')), moved: false,
    };
  }

  function move(pointer: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.pointer !== pointer.pointerId) return;
    if (!active.moved && Math.hypot(active.x - pointer.clientX, active.y - pointer.clientY) < 5) return;
    if (!active.moved) pointer.currentTarget.setPointerCapture?.(pointer.pointerId);
    active.moved = true;
    const next = dragRange(active, pointer.clientX, pointer.clientY);
    setPreview((previous) => previous && next && +previous.from === +next.from && +previous.to === +next.to ? previous : next);
  }

  function finish(pointer: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.pointer !== pointer.pointerId) return;
    gesture.current = null;
    setPreview(null);
    if (!active.moved) return;
    suppressClick.current = true;
    window.setTimeout(() => { suppressClick.current = false; }, 0);
    const range = dragRange(active, pointer.clientX, pointer.clientY);
    if (!range) return;
    if (active.event) onEdit?.(active.event, range);
    else if (canSelect?.(range.from) !== false) onRange?.(range);
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, index: number, minute: number) {
    if (event.key === 'Escape' && keyboardAnchor.current) {
      keyboardAnchor.current = null;
      setPreview(null);
      return;
    }
    const shifts: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -INTERVAL], ArrowDown: [0, INTERVAL] };
    const delta = shifts[event.key];
    if (!delta) return;
    event.preventDefault();
    let nextIndex = index + delta[0];
    if (nextIndex < 0 || nextIndex >= days.length) nextIndex = index;
    const nextMinute = Math.max(0, Math.min(minute + delta[1], dayLengths[nextIndex] - INTERVAL));
    if (event.shiftKey && nextIndex === index) {
      const anchor = keyboardAnchor.current ?? { index, minute };
      keyboardAnchor.current = anchor;
      setPreview(rangeBetween(index, anchor.minute, nextMinute));
    } else {
      keyboardAnchor.current = null;
      setPreview(null);
    }
    grid.current?.querySelector<HTMLButtonElement>(`[data-slot="${nextIndex}-${nextMinute}"]`)?.focus({ preventScroll: true });
    const target = grid.current?.querySelector(`[data-slot="${nextIndex}-${nextMinute}"]`);
    target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function select(index: number, minute: number) {
    if (suppressClick.current) return;
    const anchor = keyboardAnchor.current;
    keyboardAnchor.current = null;
    setPreview(null);
    const range = rangeBetween(index, anchor?.index === index ? anchor.minute : minute, minute);
    if (canSelect?.(range.from) !== false) onRange?.(range);
  }

  return (
    <div className="calendar-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Hourly calendar">
      <div className="calendar-timeline" data-week={days.length > 1} data-unpublished={markUnpublished} style={{ '--columns': days.length } as CSSProperties}>
        <div className="calendar-timeline__header">
          <span aria-hidden="true" />
          {days.map((day) => {
            const today = dayKey(now) === dayKey(day);
            return (
              <button type="button" className="calendar-day-heading" title={fullDay.format(day)}
                aria-current={today ? 'date' : undefined} key={dayKey(day)} onClick={() => onDay(day)}>
                <span>{weekDay.format(day)}</span>{' '}<strong>{shortDay.format(day)}</strong>
              </button>
            );
          })}
        </div>
        <div className="calendar-timeline__grid" ref={grid} onPointerMove={move} onPointerUp={finish} onPointerCancel={() => {
          gesture.current = null;
          setPreview(null);
        }}>
          <div className="calendar-hours" aria-hidden="true">
            {Array.from({ length: Math.ceil(lastMinute / 60) }, (_, hour) => {
              const reference = days.find((day) => minutesInDay(day) === 1440) ?? days[0];
              const time = atMinute(reference, hour * 60);
              return <span key={hour} style={{ top: hour * HOUR_HEIGHT }}>
                {minutesInDay(reference) === 1440 ? clockTime.format(time) : zonedTime.format(time)}
              </span>;
            })}
          </div>
          {days.map((day, index) => {
            const length = dayLengths[index];
            const isToday = dayKey(day) === dayKey(now);
            const timeLabel = length === 1440 ? clockTime : zonedTime;
            const startPreview = preview ? Math.max(+day, +preview.from) : 0;
            const endPreview = preview ? Math.min(+atMinute(day, length), +preview.to) : 0;
            return (
              <div className="calendar-column" key={dayKey(day)} data-calendar-column data-today={isToday} data-selectable={Boolean(onRange)}
                style={{ height: length * UNIT, '--hour-height': `${HOUR_HEIGHT}px` } as CSSProperties}>
                {onRange && Array.from({ length: Math.floor(length / INTERVAL) }, (_, slot) => {
                  const minute = slot * INTERVAL;
                  const date = atMinute(day, minute);
                  const inactive = canSelect?.(date) === false;
                  return (
                    <button type="button" className="calendar-slot" key={minute} data-slot={`${index}-${minute}`}
                      aria-label={`${fullDay.format(day)}, ${timeLabel.format(date)}`} aria-disabled={inactive || undefined}
                      tabIndex={index === roving.index && minute === roving.minute ? 0 : -1}
                      style={{ top: minute * UNIT, height: INTERVAL * UNIT }}
                      onFocus={() => setRoving({ index, minute })} onKeyDown={(event) => keyboard(event, index, minute)}
                      onPointerDown={(pointer) => begin(pointer, index, minute)} onClick={() => select(index, minute)}
                    />
                  );
                })}
                {length !== 1440 && days.length > 1 && Array.from({ length: Math.ceil(length / 60) }, (_, index) =>
                  <span className="calendar-offset-hour" key={index} aria-hidden="true" style={{ top: index * HOUR_HEIGHT }}>
                    {zonedTime.format(atMinute(day, index * 60))}
                  </span>,
                )}
                {positionEvents(events, day).map(({ event, top, length: duration, lane, lanes }) => (
                  <button type="button" className="calendar-event" key={event.key} data-category={event.category} data-cancelled={event.status === 'Cancelled'}
                    data-editable={event.editable} data-compact={duration < 60}
                    title={`${event.title}, ${event.status}, ${timeLabel.format(event.start)}–${timeLabel.format(event.end)}`}
                    style={{ top: top * UNIT, height: duration * UNIT, left: `calc(${100 * lane / lanes}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                    onPointerDown={(pointer) => {
                      const minute = locate(pointer.clientX, pointer.clientY, index, !event.selectable).minute;
                      begin(pointer, index, minute, event.selectable ? undefined : event);
                    }}
                    onClick={(click) => {
                      if (suppressClick.current) return;
                      const minute = event.selectable && click.detail > 0
                        ? locate(click.clientX, click.clientY, index).minute
                        : undefined;
                      const start = minute === undefined ? undefined : new Date(Math.max(+event.start, +atMinute(day, minute)));
                      onEvent(event, start);
                    }}>
                    <span className="calendar-status">{event.status}</span>
                    <strong>{event.title}</strong>
                    <span>{timeLabel.format(event.start)}–{timeLabel.format(event.end)}</span>
                    {event.editable && +event.end <= +atMinute(day, length) && <i data-resize aria-hidden="true" />}
                  </button>
                ))}
                {startPreview < endPreview && (
                  <div className="calendar-selection" aria-hidden="true" style={{ top: (startPreview - +day) / MINUTE * UNIT, height: (endPreview - startPreview) / MINUTE * UNIT }}>
                    {timeLabel.format(startPreview)}–{timeLabel.format(endPreview)}
                  </div>
                )}
                {isToday && !commonClock && <div className="calendar-now" aria-hidden="true" style={{ top: (+now - +day) / MINUTE * UNIT }}><span>{timeLabel.format(now)}</span></div>}
              </div>
            );
          })}
          {today && commonClock && (
            <div className="calendar-now calendar-now--across" aria-hidden="true" style={{ top: (+now - +today) / MINUTE * UNIT }}>
              <span>{clockTime.format(now)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
