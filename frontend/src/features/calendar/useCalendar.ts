import { useEffect, useMemo, useState } from 'react';
import { rangeFor, startOfDay, type CalendarView } from './dates';

export function useCalendar(initialDate?: Date) {
  const [date, setDate] = useState(() => startOfDay(initialDate ?? new Date()));
  const [view, setView] = useState<CalendarView>(() => window.matchMedia?.('(max-width: 640px)').matches ? 'Day' : 'Week');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const range = useMemo(() => rangeFor(date, view), [date, view]);
  return { date, setDate, view, setView, range, now };
}
