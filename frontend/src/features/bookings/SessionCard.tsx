import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../shared/api/client';
import { useFocusOnFailure } from '../../shared/hooks/useFocusOnFailure';
import { hoursText, PolicyGate, usePolicy, type BookingPolicy } from '../../shared/policy';
import { Alert, Button, TextArea } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL } from '../../shared/utils/datetime';
import { SessionFeedback } from '../feedback';
import { ParticipantNoShow } from '../noShowReports';
import { sessionCalendar } from './calendar';
import { sessionsApi } from './api';
import {
  bookingError,
  byteLength,
  cancellationClosed,
  isLateCancellation,
  isWebLink,
  PURPOSE_LABEL,
  REASON_MAX_BYTES,
  statusLabel,
} from './rules';
import type { Session, SessionStatus } from './types';

const CANCELLABLE: SessionStatus[] = ['REQUESTED', 'ACCEPTED'];

interface SessionCardProps {
  session: Session;
  onChanged: (session: Session) => void;
  /** Called when the server says the session changed meanwhile (409), so the list refetches it. */
  onStale?: () => void;
  timeZone?: string;
}

/** One session as the viewer sees it: what, when, status, their role, and what they can do. */
export function SessionCard({ session, onChanged, onStale, timeZone = browserTimeZone() }: SessionCardProps) {
  const [cancelling, setCancelling] = useState(false);
  const { policy } = usePolicy();
  const when = new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
  const until = new Intl.DateTimeFormat(undefined, { timeZone, hour: '2-digit', minute: '2-digit' });
  const calendar = session.viewer_role ? sessionCalendar(session) : null;
  const role = session.viewer_role === 'TUTOR' ? 'You are the tutor' : 'You are the student';
  const byMe =
    session.cancelled_by_user_id &&
    session.cancelled_by_user_id === (session.viewer_role === 'TUTOR' ? session.tutor_id : session.student_id);

  return (
    <li id={'session-' + session.id} tabIndex={-1} className="card session agenda-entry">
      <time className="agenda-date" dateTime={session.starts_at} aria-hidden="true">
        <strong>{new Date(session.starts_at).toLocaleDateString(undefined, { day: '2-digit', timeZone })}</strong>
        <span>{new Date(session.starts_at).toLocaleDateString(undefined, { month: 'short', timeZone })}</span>
      </time>
      <div className="agenda-body">
        <div className="session__head">
          <h3 className="card__title">{session.subject_name}</h3>
          <span className={`badge badge--${session.status.toLowerCase()}`}>{statusLabel(session)}</span>
        </div>
        <p className="card__meta">
          {when.format(new Date(session.starts_at))}–{until.format(new Date(session.ends_at))} ·{' '}
          {session.duration_minutes} min · {MODE_LABEL[session.mode]} ·{' '}
          {PURPOSE_LABEL[session.purpose] ?? session.purpose}
        </p>
        <p className="card__meta">{role}</p>
        <p>{session.description}</p>

        {session.status === 'REQUESTED' && (
          <p className="muted">Reply due {when.format(new Date(session.expires_at))}.</p>
        )}
        {session.status === 'ACCEPTED' && session.meeting_link && (
          <p>
            Meeting link:{' '}
            {isWebLink(session.meeting_link) ? (
              <a href={session.meeting_link} target="_blank" rel="noreferrer noopener">
                {session.meeting_link}
              </a>
            ) : (
              session.meeting_link
            )}
          </p>
        )}
        {session.status === 'ACCEPTED' && session.meeting_room && <p>Room: {session.meeting_room}</p>}
        {session.status === 'DECLINED' && session.decline_reason && <p>Reason: {session.decline_reason}</p>}
        {session.status === 'CANCELLED' && (
          <p>
            {byMe ? 'You cancelled' : 'Cancelled'}
            {session.is_late_cancellation
              ? policy
                ? ` less than ${hoursText(policy.booking.late_cancellation_hours)} before the start`
                : ' late'
              : ''}
            {session.cancellation_reason ? `. Reason: ${session.cancellation_reason}` : '.'}
          </p>
        )}

        {session.status === 'COMPLETED' && session.viewer_role && (
          <SessionFeedback sessionId={session.id} subjectName={session.subject_name} viewerRole={session.viewer_role} />
        )}

        {session.viewer_role && (session.status === 'ACCEPTED' || session.status === 'COMPLETED') && (
          <ParticipantNoShow sessionId={session.id} endsAt={session.ends_at} />
        )}
        <details className="session-options">
          <summary>Session options</summary>
          <div>
            {calendar && (
              <p>
                <a
                  className="button button--link"
                  download="tutti-session.ics"
                  href={'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendar)}
                >
                  Add to calendar
                </a>
              </p>
            )}
            {CANCELLABLE.includes(session.status) &&
              !cancellationClosed(session.starts_at) &&
              (cancelling ? (
                <PolicyGate>
                  {(rules) => (
                    <CancelForm
                      session={session}
                      booking={rules.booking}
                      onStale={onStale}
                      onCancel={() => setCancelling(false)}
                      onCancelled={(updated) => {
                        setCancelling(false);
                        onChanged(updated);
                      }}
                    />
                  )}
                </PolicyGate>
              ) : (
                <Button
                  variant="link"
                  onClick={() => setCancelling(true)}
                  aria-label={`Cancel session: ${session.subject_name} on ${when.format(new Date(session.starts_at))}`}
                >
                  Cancel session
                </Button>
              ))}
            <p className="session__report">
              <Link
                to={`/report?session=${session.id}`}
                aria-label={`Report a problem with ${session.subject_name} on ${when.format(new Date(session.starts_at))}`}
              >
                Report a problem
              </Link>
            </p>
          </div>
        </details>
      </div>
    </li>
  );
}

function CancelForm({
  session,
  booking,
  onCancel,
  onCancelled,
  onStale,
}: {
  session: Session;
  booking: BookingPolicy;
  onCancel: () => void;
  onCancelled: (session: Session) => void;
  onStale?: () => void;
}) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, alertRef, signalFailure } = useFocusOnFailure();
  const late = isLateCancellation(session.starts_at, booking);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = reason.trim();
    const problem = !text
      ? 'Give a reason; the other person sees it.'
      : byteLength(text) > REASON_MAX_BYTES
        ? 'This reason is too long.'
        : undefined;
    setReasonError(problem);
    setFormError(null);
    if (problem) {
      signalFailure();
      return;
    }
    setSubmitting(true);
    try {
      onCancelled(await sessionsApi.cancel(session.id, text));
    } catch (error) {
      setFormError(bookingError(error));
      if (error instanceof ApiError && error.status === 409) onStale?.();
      setSubmitting(false);
      signalFailure();
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => void submit(event)}
      className="form cancel-form"
      aria-label="Cancel session"
    >
      <h3>Cancel this session?</h3>
      {formError && (
        <div ref={alertRef} tabIndex={-1}>
          <Alert>{formError}</Alert>
        </div>
      )}
      {late && (
        <Alert kind="warning" title="This is a late cancellation">
          The session starts in less than {hoursText(booking.late_cancellation_hours)}. Late cancellations are recorded,
          and repeated ones are reported to your faculty coordinator.
        </Alert>
      )}
      <TextArea
        label="Reason for cancellation"
        name="reason"
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          setReasonError(undefined);
        }}
        error={reasonError}
        hint="The other person sees this reason."
      />
      <div className="button-row">
        <Button type="submit" variant="danger" loading={submitting}>
          Cancel the session
        </Button>
        <Button variant="link" onClick={onCancel} disabled={submitting}>
          Keep session
        </Button>
      </div>
    </form>
  );
}
