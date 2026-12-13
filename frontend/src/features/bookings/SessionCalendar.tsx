import { CalendarDays, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { ScheduleBoard } from '../availability/ScheduleBoard';
import { MODE_LABEL } from '../../shared/utils/datetime';
import { STATUS_LABEL } from './rules';
import type { Session } from './types';

/** A second view of the same authorized session list. Its entries lead to the existing actions. */
export function SessionCalendar({ sessions }: { sessions: Session[] }) {
  const [open, setOpen] = useState(false);
  if (!sessions.length) return null;
  return (
    <details className="session-calendar" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <CalendarDays size={18} aria-hidden />
        View session calendar
        <ChevronDown size={16} aria-hidden />
      </summary>
      {open && (
        <ScheduleBoard
          events={sessions.map((s) => ({
            ...s,
            target: 'session-' + s.id,
            label: s.subject_name,
            detail: STATUS_LABEL[s.status] + ' · ' + MODE_LABEL[s.mode],
            category: s.status === 'ACCEPTED' ? 'confirmed' : s.status === 'REQUESTED' ? 'requested' : 'inactive',
          }))}
        />
      )}
    </details>
  );
}
