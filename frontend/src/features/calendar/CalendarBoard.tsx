import { useRef, useState, type ReactNode } from 'react';
import { Button, Icon } from '../../shared/ui';
import { useMediaQuery } from '../../shared/hooks/useMediaQuery';
import { browserTimeZone } from '../../shared/utils/datetime';
import { Agenda, MonthGrid } from './CalendarDays';
import { calendarViews, clockTime, dayKey, daysIn, fullDay, monthName, moveDate, rangeFor, shortDay, startOfDay, titleFor, type DateRange } from './dates';
import { categoryLabels, type CalendarCategory, type CalendarEvent } from './events';
import type { useCalendar } from './useCalendar';
import { Timeline } from './Timeline';
import './calendar.css';

interface BoardProps<T extends CalendarEvent> {
  calendar: ReturnType<typeof useCalendar>;
  heading: string;
  description?: string;
  navigation?: ReactNode;
  embedded?: boolean;
  sessionSidebar?: boolean;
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

export function CalendarBoard<T extends CalendarEvent>({ calendar, heading, description, navigation, embedded, sessionSidebar, links, action, filters, notices, events, onEvent, onRange, onEdit, canSelect, markUnpublished }: BoardProps<T>) {
  const { date, setDate, view, setView, range, now } = calendar;
  const [hidden, setHidden] = useState<CalendarCategory[]>([]);
  const [miniDate, setMiniDate] = useState<{ base: string; date: Date } | null>(null);
  const [selection, setSelection] = useState<{ range: string; key: string | null }>();
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const filterPanel = useRef<HTMLDetailsElement>(null);
  const wide = useMediaQuery('(min-width: 72rem)');
  const base = dayKey(date);
  const mini = miniDate?.base === base ? miniDate.date : date;
  const shown = events.filter((event) => !hidden.includes(event.category));
  const sessions = shown.filter((event) => event.category !== 'availability').sort((a, b) => +a.start - +b.start);
  const rangeKey = range.from.toISOString() + range.to.toISOString();
  const current = selection?.range === rangeKey
    ? sessions.find((item) => item.key === selection.key)
    : sessions.find((item) => +item.end > +now && item.category !== 'cancelled') ?? sessions[0];
  const Heading = embedded ? 'h2' : 'h1';
  const views = embedded ? (['Week', 'Day'] as const) : calendarViews;

  function openDay(day: Date) {
    setDate(day);
    setView('Day');
  }
  function inspect(entry: T, suggestedStart?: Date) {
    if (sessionSidebar && wide && entry.category !== 'availability') {
      setSelection({ range: rangeKey, key: entry.key });
      requestAnimationFrame(() => detailHeading.current?.focus({ preventScroll: true }));
    } else {
      onEvent(entry, suggestedStart);
    }
  }

  return (
    <section className={embedded ? 'calendar-page availability-planner' : 'calendar-page page'}>
      <header className="calendar-heading">
        <div><Heading>{heading}</Heading>{description && <p>{description}</p>}{links}</div>
        {action}
      </header>
      {navigation}
      <div className="schedule-columns" data-sidebar={Boolean(sessionSidebar)}>
        <div className="calendar-workspace">
          <div className="calendar-toolbar">
            <div className="calendar-toolbar__nav">
              <Button variant="secondary" onClick={() => setDate(startOfDay(new Date()))}>Today</Button>
              <button type="button" className="calendar-arrow" aria-label="Previous date range" onClick={() => setDate(moveDate(date, view, -1))}>‹</button>
              <button type="button" className="calendar-arrow" aria-label="Next date range" onClick={() => setDate(moveDate(date, view, 1))}>›</button>
            </div>
            <h2 aria-live="polite">{titleFor(date, view, range)}</h2>
            <div className="calendar-views" role="group" aria-label="Calendar view">
              {views.map((item) => <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>{item}</button>)}
            </div>
          </div>
          {notices}
          <div className="calendar-canvas">
            {view === 'Month' && <MonthGrid month={date} range={range} selected={date} today={now} events={shown} onDay={openDay} onEvent={inspect} />}
            {view === 'Agenda' && <Agenda range={range} events={shown} onEvent={inspect} />}
            {(view === 'Day' || view === 'Week') && (
              <Timeline hourHeight={embedded && view === 'Week' ? 36 : undefined} days={view === 'Day' ? [range.from] : daysIn(range)} now={now} events={shown} onDay={openDay}
                onEvent={inspect} onRange={onRange} onEdit={onEdit} canSelect={canSelect} markUnpublished={markUnpublished} />
            )}
          </div>
          {!embedded && <fieldset className="calendar-legend">
            <legend>Show on calendar</legend>
            {(Object.entries(categoryLabels) as [CalendarCategory, string][]).map(([category, label]) => (
              <label className="legend-choice" key={category} data-category={category}>
                <input type="checkbox" checked={!hidden.includes(category)} onChange={(event) => setHidden((previous) => event.target.checked ? previous.filter((item) => item !== category) : [...previous, category])} />
                <span className="legend-swatch" aria-hidden="true" />{label}
              </label>
            ))}
          </fieldset>}
          <details className="calendar-filters" ref={filterPanel}>
            <summary><Icon name="calendar" />Calendar filters <span>{browserTimeZone()}</span></summary>
            <div className="calendar-tools">
              <div className="calendar-sidebar__month">
                <div className="calendar-mini-controls">
                  <strong>{monthName.format(mini)}</strong>
                  <button type="button" className="calendar-arrow" aria-label="Previous month in date picker" onClick={() => setMiniDate({ base, date: moveDate(mini, 'Month', -1) })}>‹</button>
                  <button type="button" className="calendar-arrow" aria-label="Next month in date picker" onClick={() => setMiniDate({ base, date: moveDate(mini, 'Month', 1) })}>›</button>
                </div>
                <MonthGrid month={mini} range={rangeFor(mini, 'Month')} selected={date} today={now} mini events={[]} onDay={(day) => {
                  setDate(day);
                  if (filterPanel.current) {
                    filterPanel.current.open = false;
                    filterPanel.current.querySelector('summary')?.focus();
                  }
                }} />
              </div>
              <div>{filters}{onRange && <p className="calendar-filter-hint">Use arrow keys to move through times. Hold Shift with an arrow to extend a selection.</p>}</div>
            </div>
          </details>
        </div>
        {sessionSidebar && wide && <aside className="schedule-context" aria-label="Schedule overview">
          {current && <section className="schedule-card">
            <header><Icon name="calendar" /><h2 ref={detailHeading} tabIndex={-1}>Session details</h2><button className="calendar-arrow" aria-label="Close session details" onClick={() => {
              setSelection({ range: rangeKey, key: null });
              document.querySelector<HTMLElement>('.calendar-views [aria-pressed=true]')?.focus();
            }}>×</button></header>
            <div className="schedule-card__title"><h3>{current.title}</h3><span className="state-tag" data-category={current.category}>{current.status}</span></div>
            <dl className="schedule-facts">
              {current.detail && <div><dt><Icon name="people" />Tutor</dt><dd>{current.detail}</dd></div>}
              <div><dt><Icon name="calendar" />Date</dt><dd>{fullDay.format(current.start)}</dd></div>
              <div><dt><Icon name="clock" />Time</dt><dd>{clockTime.format(current.start)} – {clockTime.format(current.end)}</dd></div>
              {current.mode && <div><dt><Icon name="book" />Format</dt><dd>{current.mode}</dd></div>}
            </dl>
            <div className="schedule-actions"><Button variant="secondary" onClick={() => onEvent(current)}>Manage session <Icon name="arrow" /></Button></div>
          </section>}
          <section className="schedule-card">
            <header><Icon name="list" /><h2>Sessions in this period</h2></header>
            {sessions.length ? <ul className="period-sessions">
              {sessions.map((item) => <li key={item.key}><button type="button" onClick={() => inspect(item)} aria-pressed={item.key === current?.key}>
                <span className="period-icon" data-category={item.category}><Icon name={item.category === 'pending' ? 'clock' : 'calendar'} /></span>
                <span><strong>{item.title}</strong><small>{shortDay.format(item.start)} · {clockTime.format(item.start)} – {clockTime.format(item.end)}</small></span>
                <span className="state-tag" data-category={item.category}>{item.status}</span>
              </button></li>)}
            </ul> : <p className="schedule-empty">No sessions in this date range.</p>}
          </section>
        </aside>}
      </div>
    </section>
  );
}
