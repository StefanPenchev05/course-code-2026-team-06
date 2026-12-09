import { addDays, startOfDay, MINUTE } from './dates';

export type CalendarCategory = 'availability' | 'pending' | 'confirmed' | 'completed' | 'cancelled';
export const categoryLabels: Record<CalendarCategory, string> = {
  availability: 'Availability',
  pending: 'Pending',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled and closed',
};

export interface CalendarEvent {
  key: string;
  title: string;
  start: Date;
  end: Date;
  category: CalendarCategory;
  status: string;
  detail?: string;
  mode?: string;
  editable?: boolean;
  selectable?: boolean;
  hasReservation?: boolean;
}

export interface PositionedEvent<T extends CalendarEvent> {
  event: T;
  top: number;
  length: number;
  lane: number;
  lanes: number;
}

export function intersects(event: CalendarEvent, start: Date, end: Date): boolean {
  return event.start < end && event.end > start;
}

export function eventsOnDay<T extends CalendarEvent>(events: readonly T[], day: Date): T[] {
  const end = startOfDay(addDays(day, 1));
  return events.filter((event) => intersects(event, day, end)).sort((a, b) => +a.start - +b.start || +b.end - +a.end);
}

/** Greedy interval partitioning, reset at each non-overlapping group. Units are elapsed minutes. */
export function positionEvents<T extends CalendarEvent>(events: readonly T[], day: Date): PositionedEvent<T>[] {
  const result: PositionedEvent<T>[] = [];
  const dayEnd = +startOfDay(addDays(day, 1));
  let group: PositionedEvent<T>[] = [];
  let groupEnd = +day;
  let laneEnds: number[] = [];
  function finishGroup() {
    for (const item of group) item.lanes = laneEnds.length;
    group = [];
    laneEnds = [];
  }
  for (const event of eventsOnDay(events, day)) {
    const start = Math.max(+day, +event.start);
    const end = Math.min(dayEnd, +event.end);
    if (start >= groupEnd) finishGroup();
    let lane = laneEnds.findIndex((lastEnd) => lastEnd <= start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = end;
    groupEnd = Math.max(groupEnd, end);
    const item = { event, top: (start - +day) / MINUTE, length: (end - start) / MINUTE, lane, lanes: 1 };
    group.push(item);
    result.push(item);
  }
  finishGroup();
  return result;
}
