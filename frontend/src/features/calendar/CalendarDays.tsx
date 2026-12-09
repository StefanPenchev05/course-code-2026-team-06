import { addDays, clockTime, dayKey, daysIn, fullDay, monthName, shortDay, weekDay, type DateRange } from './dates';
import { eventsOnDay, type CalendarEvent } from './events';

const weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function MonthGrid<T extends CalendarEvent>({ month, range, selected, today, mini = false, events, onDay, onEvent }: {
  month: Date;
  range: DateRange;
  selected: Date;
  today: Date;
  mini?: boolean;
  events: readonly T[];
  onDay: (day: Date) => void;
  onEvent?: (event: T) => void;
}) {
  return (
    <table className={mini ? 'calendar-mini' : 'calendar-month'} aria-label={monthName.format(month)}>
      <thead><tr>{weekdayLabels.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>
        {daysIn(range).filter((_date, index) => index % 7 === 0).map((week) => (
          <tr key={dayKey(week)}>
            {Array.from({ length: 7 }, (_, index) => addDays(week, index)).map((date) => {
              const entries = mini ? [] : eventsOnDay(events, date);
              const current = dayKey(date) === dayKey(today);
              return (
                <td key={dayKey(date)} data-outside={date.getMonth() !== month.getMonth()} data-today={current}>
                  <button type="button" className="calendar-date" aria-current={current ? 'date' : undefined}
                    aria-pressed={mini ? dayKey(selected) === dayKey(date) : undefined}
                    aria-label={fullDay.format(date)} onClick={() => onDay(date)}>
                    {date.getDate()}
                  </button>
                  {entries.slice(0, 3).map((event) => (
                    <button className="calendar-month__event" data-category={event.category} data-cancelled={event.status === 'Cancelled'} key={event.key}
                      title={`${event.title}, ${event.status}`} onClick={() => onEvent?.(event)}>
                      <span className="calendar-month__event-title">{clockTime.format(event.start)} {event.title}</span>
                      <span className="calendar-status calendar-month__event-status">{event.status}</span>
                    </button>
                  ))}
                  {entries.length > 3 && (
                    <button type="button" className="calendar-more" onClick={() => onDay(date)}
                      aria-label={`+${entries.length - 3} more on ${fullDay.format(date)}`}>
                      +{entries.length - 3} more
                    </button>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Agenda<T extends CalendarEvent>({ range, events, onEvent }: {
  range: DateRange;
  events: readonly T[];
  onEvent: (event: T) => void;
}) {
  const dates = daysIn(range).map((day) => ({ day, events: eventsOnDay(events, day) })).filter((group) => group.events.length > 0);
  if (!dates.length) return <p className="calendar-empty">There are no events in this date range.</p>;
  return (
    <div className="calendar-agenda">
      {dates.map(({ day, events: entries }) => (
        <section key={dayKey(day)} className="calendar-agenda__day">
          <h2>{weekDay.format(day)}, {shortDay.format(day)}</h2>
          <ul>
            {entries.map((event) => (
              <li key={event.key}>
                <button type="button" className="calendar-agenda__event" data-category={event.category} data-cancelled={event.status === 'Cancelled'} onClick={() => onEvent(event)}>
                  <span>{clockTime.format(event.start)}–{clockTime.format(event.end)}</span>
                  <span><strong>{event.title}</strong>{event.detail && <small>{event.detail}</small>}</span>
                  <span className="calendar-status calendar-event-status">{event.status}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
