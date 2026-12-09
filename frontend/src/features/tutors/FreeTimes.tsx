import { useEffect, useRef, useState, type Ref } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { useAvailabilityWatch, useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, Icon, Spinner } from '../../shared/ui';
import { browserTimeZone, groupByDay, MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { addDays, dayKey, daysIn, fullDay, monthName, moveDate, rangeFor, startOfDay } from '../calendar/dates';
import { collectCalendarPages } from '../calendar/useCalendarData';
import { tutorsApi } from './api';
import type { FreeSlot } from './types';

type Load = { key: string; slots: FreeSlot[] } | { key: string; message: string };

interface FreeTimesProps {
  tutorId: string;
  headingRef: Ref<HTMLHeadingElement>;
  selected: FreeSlot | null;
  onSelect: (slot: FreeSlot) => void;
  reloadKey: number;
  onSlots: (slots: FreeSlot[]) => void;
}

export function FreeTimes({ tutorId, headingRef, selected, reloadKey, onSelect, onSlots }: FreeTimesProps) {
  const [today] = useState(() => startOfDay(new Date()));
  const [month, setMonth] = useState(today);
  const [pickedDay, setPickedDay] = useState('');
  const [load, setLoad] = useState<Load | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);
  useAvailabilityWatch([tutorId], refresh);
  useLiveRefresh(['availability.changed'], refresh, { entityId: tutorId });

  const range = rangeFor(month, 'Month');
  const from = range.from.toISOString();
  const to = range.to.toISOString();
  const key = tutorId + from + to;
  const callback = useRef(onSlots);
  useEffect(() => { callback.current = onSlots; }, [onSlots]);
  // The student may be browsing another month while a request is open. Revalidate
  // that selection separately, so switching months never invalidates a valid draft.
  const outside = selected && (Date.parse(selected.starts_at) < +range.from || Date.parse(selected.starts_at) >= +range.to);
  const otherStart = outside ? selected.starts_at : '';
  const otherEnd = outside ? selected.ends_at : '';
  useEffect(() => {
    const controller = new AbortController();
    const read = (start: string, end: string) => collectCalendarPages((offset) =>
      tutorsApi.availability(tutorId, new Date(start), new Date(end), offset, controller.signal));
    Promise.all([read(from, to), otherStart ? read(otherStart, otherEnd) : []]).then(
      ([slots, other]) => {
        if (controller.signal.aborted) return;
        setLoad({ key, slots });
        callback.current([...slots, ...other]);
      },
      (failure: unknown) => {
        if (!controller.signal.aborted) setLoad({ key, message: errorMessage(failure) });
      },
    );
    return () => controller.abort();
  }, [from, to, tutorId, reloadKey, key, revision, otherStart, otherEnd]);

  const current = load?.key === key ? load : null;
  const timeZone = browserTimeZone();
  const groups = groupByDay(current && 'slots' in current ? current.slots : [], timeZone);
  const byDay = new Map(groups.map((group) => [group.key, group]));
  const day = byDay.get(pickedDay) ?? groups[0];

  return (
    <section className="profile-dates" id="booking" aria-labelledby="free-times-heading">
      <h2 id="free-times-heading" ref={headingRef} tabIndex={-1}>Book a session</h2>
      <div className="profile-date-caption">
        <h3>Select a date</h3>
        <Button variant="secondary" onClick={() => { setMonth(today); setPickedDay(dayKey(today)); }}>Today</Button>
      </div>
      <div className="profile-month">
        <div className="profile-month__controls">
          <button type="button" aria-label="Previous month" disabled={monthName.format(month) === monthName.format(today)}
            onClick={() => setMonth(moveDate(month, 'Month', -1))}>‹</button>
          <strong aria-live="polite">{monthName.format(month)}</strong>
          <button type="button" aria-label="Next month" onClick={() => setMonth(moveDate(month, 'Month', 1))}>›</button>
        </div>
        <table aria-label={`Available dates in ${monthName.format(month)}`}>
          <thead><tr>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
          <tbody>{daysIn(range).filter((_value, index) => index % 7 === 0).map((week) => (
            <tr key={dayKey(week)}>{Array.from({ length: 7 }, (_, index) => {
              const date = addDays(week, index);
              const dateKey = dayKey(date);
              const hasTime = byDay.has(dateKey);
              return <td key={dateKey} data-outside={date.getMonth() !== month.getMonth()}>
                <button type="button" disabled={!hasTime} aria-current={dateKey === dayKey(today) ? 'date' : undefined}
                  aria-label={fullDay.format(date)} aria-pressed={day?.key === dateKey}
                  onClick={() => setPickedDay(dateKey)}>{date.getDate()}</button>
              </td>;
            })}</tr>
          ))}</tbody>
        </table>
      </div>
      {!current && <Spinner label="Loading available times…" />}
      {current && 'message' in current && <Alert action={<Button variant="secondary" onClick={refresh}>Try again</Button>}>{current.message}</Alert>}
      {current && 'slots' in current && !day && <p className="muted">No free times in this calendar range.</p>}
      {day && (
        <div className="profile-times">
          <h3>{day.label}</h3>
          <ul className="profile-times__list">
            {day.items.map((slot) => (
              <li key={slot.id + slot.starts_at}>
                <button type="button" className="slot__button" aria-pressed={selected?.id === slot.id && selected.starts_at === slot.starts_at}
                  onClick={() => onSelect(slot)} aria-label={`Book ${day.label}, ${timeRange(slot, timeZone)}, ${MODE_LABEL[slot.allowed_mode]}`}>
                  <span>{timeRange(slot, timeZone)}</span> <small>{MODE_LABEL[slot.allowed_mode]}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="profile-times__zone"><Icon name="clock" />{timeZone}</p>
    </section>
  );
}
