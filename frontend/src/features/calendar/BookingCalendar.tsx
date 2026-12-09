import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ScheduleNavigation } from '../../app/WorkspaceNavigation';
import { errorMessage } from '../../shared/api/errors';
import { useAvailabilityWatch, useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, ConfirmAction, Icon, SelectField, Spinner } from '../../shared/ui';
import { MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { availabilityApi } from '../availability/api';
import { availabilityError } from '../availability/errors';
import type { Window } from '../availability/types';
import { sessionsApi } from '../bookings/api';
import { BookingForm, type BookingDraft } from '../bookings/BookingForm';
import { ParticipantCancellation, SessionCard } from '../bookings/SessionCard';
import { statusLabel } from '../bookings/rules';
import { TutorSessionCard } from '../bookings/TutorSessionCard';
import type { Session } from '../bookings/types';
import { tutorsApi } from '../tutors/api';
import type { FreeSlot, TutorProfile } from '../tutors/types';
import { AvailabilityEditor } from './AvailabilityEditor';
import { CalendarBoard } from './CalendarBoard';
import { useCalendar } from './useCalendar';
import { CalendarDialog } from './CalendarDialog';
import { atMinute, defaultAvailability, fullDay, INTERVAL, MINUTE, nextInterval, zonedTime, type DateRange } from './dates';
import { type CalendarCategory, type CalendarEvent } from './events';
import { collectCalendarPages, useCalendarData } from './useCalendarData';

type Item = CalendarEvent & ({ kind: 'session'; session: Session } | { kind: 'own'; window: Window } | { kind: 'free'; slot: FreeSlot });
type Panel =
  | { kind: 'inspect'; key: string }
  | { kind: 'edit'; range: DateRange; window?: Window }
  | { kind: 'book'; slot: FreeSlot; start?: Date; duration?: number }
  | { kind: 'choose'; date: Date }
  | { kind: 'blocked'; date: Date };

function sessionCategory(session: Session): CalendarCategory {
  if (session.status === 'REQUESTED') return 'pending';
  if (session.status === 'ACCEPTED') return 'confirmed';
  if (session.status === 'COMPLETED') return 'completed';
  return 'cancelled';
}

function useTutorNames(ids: string[]) {
  const key = [...new Set(ids)].sort().join(',');
  const [values, setValues] = useState<{ key: string; names: Record<string, string> }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    async function readNames() {
      const names: Record<string, string> = {};
      const tutors = key.split(',');
      for (let i = 0; i < tutors.length && !controller.signal.aborted; i += 6) {
        const batch = await Promise.allSettled(tutors.slice(i, i + 6).map((id) => tutorsApi.profile(id, controller.signal)));
        for (const result of batch) {
          if (result.status === 'fulfilled') names[result.value.id] = result.value.name;
        }
      }
      if (!controller.signal.aborted) setValues({ key, names });
    }
    void readNames();
    return () => controller.abort();
  }, [key]);
  return values?.key === key ? values.names : {};
}

interface BookingCalendarProps {
  userId: string;
  manageAvailability: boolean;
  tutor?: TutorProfile;
  subjectId?: string | null;
  preferred?: Date;
  availabilityPlanner?: { revision: number; onChanged: () => void; onAdd: () => void };
}

export function BookingCalendar({ userId, manageAvailability, tutor, subjectId, preferred, availabilityPlanner }: BookingCalendarProps) {
  const calendar = useCalendar(preferred);
  const { search } = useLocation();
  const tutorId = tutor?.id;
  const [course, setCourse] = useState<{ id: string; label: string }>();
  const [tutorFilter, setTutorFilter] = useState<{ id: string; label: string }>();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [draft, setDraft] = useState<BookingDraft>();
  const [notice, setNotice] = useState('');
  const [mutationError, setMutationError] = useState('');
  const [removedEvent, setRemovedEvent] = useState<string | null>(null);

  const load = useCallback(async ({ from, to }: DateRange, signal: AbortSignal) => {
    const [sessions, own, free] = await Promise.all([
      collectCalendarPages((offset) => sessionsApi.calendar(from, to, offset, signal)),
      manageAvailability ? collectCalendarPages((offset) => availabilityApi.windows(from, to, offset, signal)) : [],
      tutorId ? collectCalendarPages((offset) => tutorsApi.availability(tutorId, from, to, offset, signal)) : [],
    ]);
    return { sessions, own, free };
  }, [manageAvailability, tutorId]);
  const { data, error, refresh } = useCalendarData(calendar.range, tutorId ?? 'personal', load, availabilityPlanner?.revision);
  useAvailabilityWatch(tutorId ? [tutorId] : [], refresh);
  useLiveRefresh(['booking.changed'], refresh);
  useLiveRefresh(['availability.changed', 'activity.changed'], refresh, { entityId: tutorId ?? userId });

  const sessions = data?.sessions ?? [];
  const names = useTutorNames(sessions.map((session) => session.tutor_id).filter((id) => id !== userId && id !== tutorId));
  const tutorLabel = (id: string) => id === userId ? 'You' : id === tutorId && tutor ? tutor.name : names[id] ?? `Tutor …${id.slice(-6)}`;
  const courseOptions = new Map(sessions.map((session) => [session.subject_id, session.subject_name]));
  const tutorOptions = new Map(sessions.map((session) => [session.tutor_id, tutorLabel(session.tutor_id)]));
  if (course && !courseOptions.has(course.id)) courseOptions.set(course.id, course.label);
  if (tutorFilter && !tutorOptions.has(tutorFilter.id)) tutorOptions.set(tutorFilter.id, tutorFilter.label);
  const reservations = new Set(sessions.filter((session) => session.status === 'REQUESTED' || session.status === 'ACCEPTED').map((session) => session.availability_slot_id));

  const items: Item[] = [
    ...sessions.map((session): Item => ({
      kind: 'session', key: `session:${session.id}`, session, title: session.subject_name,
      start: new Date(session.starts_at), end: new Date(session.ends_at),
      category: sessionCategory(session), status: session.status === 'REQUESTED' ? 'Pending request' : statusLabel(session), detail: tutorLabel(session.tutor_id), mode: MODE_LABEL[session.mode],
    })),
    ...(data?.own ?? []).filter((window) => window.id !== removedEvent).map((window): Item => {
      const hasReservation = reservations.has(window.id);
      return {
        kind: 'own', key: `own:${window.id}`, window, title: window.is_recurring ? 'Weekly availability' : 'Availability',
        start: new Date(window.starts_at), end: new Date(window.ends_at),
        category: 'availability', hasReservation, status: hasReservation ? 'Published · has a reservation' : 'Published',
        detail: MODE_LABEL[window.allowed_mode], editable: !window.is_recurring && !hasReservation && Date.parse(window.starts_at) > +calendar.now,
      };
    }),
    ...(data?.free ?? []).map((slot): Item => ({
      kind: 'free', key: `free:${slot.id}:${slot.starts_at}`, slot, title: 'Available time',
      start: new Date(slot.starts_at), end: new Date(slot.ends_at), category: 'availability',
      status: 'Available', detail: MODE_LABEL[slot.allowed_mode], selectable: true,
    })),
  ];
  const filtered = items.filter((item) => item.kind !== 'session' ||
    ((!course || item.session.subject_id === course.id) &&
      (!tutorFilter || item.session.tutor_id === tutorFilter.id)));
  const selected = panel?.kind === 'inspect' ? items.find((item) => item.key === panel.key) : undefined;
  const active = selected?.kind === 'own' && reservations.has(selected.window.id);

  function open(next: Panel) {
    setMutationError('');
    setPanel(next);
  }

  function saved(text: string) {
    setPanel(null);
    setDraft(undefined);
    setNotice(text);
    if (availabilityPlanner) availabilityPlanner.onChanged();
    else refresh();
  }

  function requestAt(date: Date, until?: Date) {
    const slot = data?.free.find((window) => Date.parse(window.starts_at) <= +date && Date.parse(window.ends_at) > +date);
    if (slot) open({ kind: 'book', slot, start: date, duration: until ? (+until - +date) / MINUTE : undefined });
    else if (tutor) open({ kind: 'blocked', date });
    else open({ kind: 'choose', date });
  }

  function chooseRange(range: DateRange) {
    if (manageAvailability) open({ kind: 'edit', range });
    else requestAt(range.from, range.to);
  }

  function primaryAction() {
    if (manageAvailability) {
      const from = defaultAvailability(calendar.date);
      chooseRange({ from, to: atMinute(from, INTERVAL * 2) });
    } else if (tutor) {
      const requested = preferred ?? nextInterval(new Date());
      const chosen = data?.free.find((slot) => Date.parse(slot.starts_at) <= +requested && Date.parse(slot.ends_at) > +requested) ?? data?.free[0];
      if (chosen) open({ kind: 'book', slot: chosen, start: preferred });
      else open({ kind: 'blocked', date: requested });
    } else {
      open({ kind: 'choose', date: defaultAvailability(calendar.date) });
    }
  }

  function openEvent(item: Item, suggestedStart?: Date) {
    if (item.kind === 'free') open({ kind: 'book', slot: item.slot, start: suggestedStart ?? preferred });
    else open({ kind: 'inspect', key: item.key });
  }

  async function remove(window: Window) {
    setMutationError('');
    try {
      await availabilityApi.removeWindow(window.id);
      setRemovedEvent(window.id);
      saved('Availability removed.');
    } catch (failure) {
      setMutationError(availabilityError(failure));
      refresh();
      throw failure;
    }
  }

  const title = panel?.kind === 'edit' ? (panel.window ? 'Edit availability' : 'Create availability')
    : panel?.kind === 'book' ? 'Request a session'
      : panel?.kind === 'choose' ? 'Find a tutor for this time'
        : panel?.kind === 'blocked' ? 'No free time at this point'
          : selected?.title ?? 'Calendar event';
  const profileLink = tutorId ? `/tutors/${encodeURIComponent(tutorId)}${search}` : '';

  return (
    <>
      <CalendarBoard calendar={calendar}
        heading={availabilityPlanner ? 'Your availability' : tutor ? `${tutor.name} · Schedule` : 'My schedule'}
        description={availabilityPlanner ? 'Set when you are available for tutoring sessions.' : tutor ? undefined : 'Manage your tutoring sessions and availability.'}
        navigation={!availabilityPlanner && !tutor && <ScheduleNavigation />}
        embedded={Boolean(availabilityPlanner)} sessionSidebar={!availabilityPlanner && !tutor && Boolean(data)}
        links={tutor && <Link to={profileLink}>Back to tutor profile</Link>}
        action={<Button onClick={availabilityPlanner?.onAdd ?? primaryAction} disabled={Boolean(tutor && !data)}><Icon name="plus" />{availabilityPlanner ? 'Add availability' : manageAvailability ? 'Create availability' : 'Request a session'}</Button>}
        filters={!availabilityPlanner && <>
          <SelectField name="calendar-course" label="Course" value={course?.id ?? ''} onChange={(event) => {
            const id = event.target.value;
            const label = courseOptions.get(id);
            setCourse(label ? { id, label } : undefined);
          }}>
            <option value="">All courses</option>
            {[...courseOptions].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </SelectField>
          <SelectField name="calendar-tutor" label="Tutor" value={tutorFilter?.id ?? ''} onChange={(event) => {
            const id = event.target.value;
            const label = tutorOptions.get(id);
            setTutorFilter(label ? { id, label } : undefined);
          }}>
            <option value="">All tutors</option>
            {[...tutorOptions].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SelectField>
          {tutor && <p className="calendar-filter-hint">Only marked free times are bookable.</p>}
        </>}
        notices={<div className="calendar-notices">
          {!data && !error && <Spinner label="Loading calendar events…" />}
          {Boolean(error) && <Alert action={<Button variant="secondary" onClick={refresh}>Try again</Button>}>{errorMessage(error)}</Alert>}
          {notice && <Alert kind="success">{notice}</Alert>}
          {preferred && tutor && <p>Preferred time {fullDay.format(preferred)} at {zonedTime.format(preferred)}.</p>}
        </div>}
        events={availabilityPlanner ? items.filter((item) => item.kind === 'own') : filtered} markUnpublished={Boolean(tutor)} onEvent={openEvent} onRange={data ? chooseRange : undefined}
        canSelect={(start) => +start > Date.now()}
        onEdit={manageAvailability ? (item, range) => {
          if (item.kind === 'own') open({ kind: 'edit', range, window: item.window });
        } : undefined}
      />
      {panel && (
        <CalendarDialog title={title} onClose={() => { setPanel(null); setDraft(undefined); }}>
          {panel.kind === 'edit' && <AvailabilityEditor range={panel.range} window={panel.window} onSaved={saved} onClose={() => setPanel(null)} />}
          {panel.kind === 'book' && tutor && (
            <BookingForm tutorName={tutor.name} offerings={tutor.offerings} subjectId={subjectId} window={panel.slot}
              suggestedStart={panel.start} suggestedDuration={panel.duration} draft={draft}
              onConflict={refresh}
              unavailableHint="The tutor’s free times changed. Choose another time to keep your request details."
              onCancel={(values) => { setDraft(values); setPanel(null); refresh(); }} onBooked={() => saved('Request sent — awaiting tutor confirmation.')}
              unavailable={Boolean(error) || !data?.free.some((slot) => slot.id === panel.slot.id && slot.starts_at === panel.slot.starts_at && slot.ends_at === panel.slot.ends_at)} />
          )}
          {panel.kind === 'choose' && (
            <div className="calendar-dialog__body">
              <p>Choose an approved tutor for {fullDay.format(panel.date)}.</p>
              <Link className="button button--primary" to={`/tutors?when=${encodeURIComponent(panel.date.toISOString())}`}>Find a tutor</Link>
            </div>
          )}
          {panel.kind === 'blocked' && (
            <div className="calendar-dialog__body">
              <p>{tutor?.name} has no published free time at {zonedTime.format(panel.date)} on {fullDay.format(panel.date)}. Select a marked free time or go to a different date.</p>
              <Button variant="secondary" onClick={() => setPanel(null)}>Back to calendar</Button>
            </div>
          )}
          {panel.kind === 'inspect' && !selected && <div className="calendar-dialog__body"><Alert kind="info">This event is no longer available.</Alert></div>}
          {selected?.kind === 'session' && (
            <div className="calendar-dialog__body">
              <p className="muted">{fullDay.format(selected.start)} · {selected.detail}</p>
              <ul className="card-list">
                {selected.session.viewer_role === 'TUTOR' && ['REQUESTED', 'ACCEPTED'].includes(selected.session.status)
                  ? <TutorSessionCard session={selected.session} onChanged={() => saved('Session updated.')} onStale={refresh} />
                  : <SessionCard session={selected.session} onChanged={() => saved('Session updated.')} onStale={refresh} />}
              </ul>
              {selected.session.viewer_role === 'TUTOR' && (
                <ParticipantCancellation session={selected.session} onChanged={() => saved('Session cancelled.')} onStale={refresh} />
              )}
            </div>
          )}
          {selected?.kind === 'own' && (
            <div className="calendar-dialog__body">
              <p>{fullDay.format(selected.start)} · {timeRange(selected.window)} · {selected.detail}</p>
              {active && <Alert kind="info">A session has reserved part of this window.</Alert>}
              {selected.window.is_recurring && <p><Link to="/tutor/availability">Manage the weekly rule</Link></p>}
              {mutationError && <Alert>{mutationError}</Alert>}
              <div className="button-row">
                {selected.editable && <Button onClick={() => open({ kind: 'edit', window: selected.window, range: { from: selected.start, to: selected.end } })}>Edit time</Button>}
                {!active && +selected.start > +calendar.now && (
                  <ConfirmAction label={selected.window.is_recurring ? 'Skip this date' : 'Remove availability'} question="Remove this time from your calendar?"
                    confirmLabel="Yes, remove" onConfirm={() => remove(selected.window)} />
                )}
              </div>
            </div>
          )}
        </CalendarDialog>
      )}
    </>
  );
}
