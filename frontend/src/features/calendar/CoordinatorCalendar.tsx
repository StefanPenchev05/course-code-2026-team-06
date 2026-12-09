import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/errors';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, Spinner } from '../../shared/ui';
import { MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { monitoringApi } from '../coordinatorMonitoring/api';
import { isCancellable, STATUS_LABEL } from '../coordinatorMonitoring/rules';
import { PolicyCancelForm } from '../coordinatorMonitoring/TutorSchedule';
import type { ScheduleEntry } from '../coordinatorMonitoring/types';
import { CalendarBoard } from './CalendarBoard';
import { useCalendar } from './useCalendar';
import { CalendarDialog } from './CalendarDialog';
import { addDays, fullDay, type DateRange } from './dates';
import type { CalendarCategory, CalendarEvent } from './events';
import { collectCalendarPages, useCalendarData } from './useCalendarData';

interface FacultyEvent extends CalendarEvent {
  entry: ScheduleEntry;
}

function category(entry: ScheduleEntry): CalendarCategory {
  if (entry.kind === 'AVAILABILITY') return 'availability';
  if (entry.status === 'REQUESTED') return 'pending';
  if (entry.status === 'ACCEPTED') return 'confirmed';
  if (entry.status === 'COMPLETED') return 'completed';
  return 'cancelled';
}

export function CoordinatorCalendar({ tutorId }: { tutorId: string }) {
  const calendar = useCalendar();
  const [selected, setSelected] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'warning'; text: string }>();
  const load = useCallback(async ({ from, to }: DateRange, signal: AbortSignal) => {
    const loads: Promise<ScheduleEntry[]>[] = [];
    // The existing monitoring endpoint accepts at most 31 elapsed days.
    for (let start = from; start < to; start = addDays(start, 7)) {
      const end = new Date(Math.min(+to, +addDays(start, 7)));
      loads.push(collectCalendarPages((offset) => monitoringApi.schedule(tutorId, start, end, signal, offset)));
    }
    const [tutor, batches] = await Promise.all([monitoringApi.tutor(tutorId, signal), Promise.all(loads)]);
    const items = [...new Map(batches.flat().map((entry) => [`${entry.kind}:${entry.id}`, entry])).values()];
    return { tutor: tutor.data, items };
  }, [tutorId]);

  const { data, error, refresh } = useCalendarData(calendar.range, tutorId, load);
  useLiveRefresh(['booking.changed'], refresh);
  useLiveRefresh(['activity.changed', 'availability.changed'], refresh, { entityId: tutorId });

  const events: FacultyEvent[] = (data?.items ?? []).map((entry) => ({
    entry, key: `${entry.kind}:${entry.id}`, title: entry.subject_name ?? 'Availability',
    category: category(entry), start: new Date(entry.starts_at), end: new Date(entry.ends_at),
    status: entry.status === 'REQUESTED' ? 'Pending request' : entry.status ? STATUS_LABEL[entry.status] : 'Published', detail: MODE_LABEL[entry.mode],
  }));
  const event = events.find((item) => item.key === selected);

  function close() {
    setSelected(null);
    setCancelling(false);
  }

  return (
    <>
      <CalendarBoard calendar={calendar} heading={data ? `${data.tutor.name} · Schedule` : 'Tutor schedule'}
        links={<Link to={`/coordinator/tutors/${encodeURIComponent(tutorId)}`}>Back to tutor record</Link>}
        notices={<div className="calendar-notices">
          {!data && !error && <Spinner label="Loading tutor schedule…" />}
          {Boolean(error) && <Alert action={<Button variant="secondary" onClick={refresh}>Try again</Button>}>{errorMessage(error)}</Alert>}
          {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
        </div>}
        events={events} onEvent={(item) => setSelected(item.key)} />
      {selected && (
        <CalendarDialog title={event?.title ?? 'Calendar event'} onClose={close}>
          <div className="calendar-dialog__body">
            {event ? (
              <>
                <p>{fullDay.format(event.start)} · {timeRange(event.entry)}</p>
                <p>{event.detail} · {event.status}</p>
                {isCancellable(event.entry.status, event.entry.starts_at) && (cancelling ? (
                  <PolicyCancelForm entry={event.entry} onClose={() => setCancelling(false)}
                    onCancelled={() => { close(); refresh(); setNotice({ kind: 'success', text: 'The session was cancelled.' }); }}
                    onConflict={(message) => { close(); refresh(); setNotice({ kind: 'warning', text: message }); }} />
                ) : <Button variant="secondary" onClick={() => setCancelling(true)}>Cancel for policy reasons</Button>)}
              </>
            ) : <Alert kind="info">This event is no longer available.</Alert>}
          </div>
        </CalendarDialog>
      )}
    </>
  );
}
