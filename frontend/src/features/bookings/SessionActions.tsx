import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../../shared/api/client';
import { useFocusOnFailure } from '../../shared/hooks/useFocusOnFailure';
import { hoursText, PolicyGate, type BookingPolicy } from '../../shared/policy';
import { Alert, Button, TextArea, TextField } from '../../shared/ui';
import { sessionsApi } from './api';
import { bookingError, byteLength, cancellationClosed, isLateCancellation, MEETING_ROOM_MAX_BYTES, REASON_MAX_BYTES, validMeetingLink } from './rules';
import type { Session } from './types';

type Action = 'accept' | 'decline' | 'cancel';

interface SessionActionsProps {
  session: Session;
  label: string;
  isTutor: boolean;
  allowCancellation: boolean;
  onChanged: (session: Session) => void;
  onStale?: () => void;
  children?: ReactNode;
}

/** One decision form at a time, whether opened from the schedule or the teaching queue. */
export function SessionActions({ session, label, isTutor, allowCancellation, onChanged, onStale, children }: SessionActionsProps) {
  const [action, setAction] = useState<Action | null>(null);
  const triggers = useRef<Partial<Record<Action, HTMLButtonElement | null>>>({});
  const returnTo = useRef<Action | null>(null);
  const canAnswer = isTutor && session.status === 'REQUESTED';
  const canCancel = allowCancellation && (session.status === 'REQUESTED' || session.status === 'ACCEPTED') && !cancellationClosed(session.starts_at);

  useEffect(() => {
    if (!action && returnTo.current) {
      triggers.current[returnTo.current]?.focus();
      returnTo.current = null;
    }
  }, [action]);

  function back() {
    returnTo.current = action;
    setAction(null);
  }

  if (canAnswer && action === 'accept') return <AcceptForm session={session} onCancel={back} onDone={onChanged} onStale={onStale} />;
  if (canAnswer && action === 'decline') return <DeclineForm session={session} onCancel={back} onDone={onChanged} onStale={onStale} />;
  if (canCancel && action === 'cancel') {
    return <PolicyGate>{(policy) => <CancelForm session={session} booking={policy.booking} onCancel={back} onCancelled={onChanged} onStale={onStale} />}</PolicyGate>;
  }
  if (!canAnswer && !canCancel && !children) return null;
  return (
    <div className="button-row session-actions">
      {canAnswer && <>
        <Button ref={(node) => { triggers.current.accept = node; }} onClick={() => setAction('accept')} aria-label={`Accept ${label}`}>Accept</Button>
        <Button variant="secondary" ref={(node) => { triggers.current.decline = node; }} onClick={() => setAction('decline')} aria-label={`Decline ${label}`}>Decline</Button>
      </>}
      {canCancel && <Button variant="secondary" ref={(node) => { triggers.current.cancel = node; }} onClick={() => setAction('cancel')} aria-label={`Cancel session: ${label}`}>
        Cancel session
      </Button>}
      {children}
    </div>
  );
}

function AcceptForm({
  session,
  onCancel,
  onDone,
  onStale,
}: {
  session: Session;
  onCancel: () => void;
  onDone: (session: Session) => void;
  onStale?: () => void;
}) {
  const online = session.mode === 'ONLINE';
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, alertRef, signalFailure } = useFocusOnFailure();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = value.trim();
    const problem = online
      ? validMeetingLink(text)
        ? undefined
        : 'Enter a meeting link that starts with https:// (for example a Teams or Zoom link).'
      : !text
        ? 'Enter the room or place where you will meet.'
        : byteLength(text) > MEETING_ROOM_MAX_BYTES
          ? 'This is too long.'
          : undefined;
    setFieldError(problem);
    setFormError(null);
    if (problem) {
      signalFailure();
      return;
    }
    setSubmitting(true);
    try {
      onDone(await sessionsApi.accept(session.id, online ? { meeting_link: text } : { meeting_room: text }));
    } catch (error) {
      setFormError(bookingError(error));
      setSubmitting(false);
      signalFailure();
      if (error instanceof ApiError && error.status === 409) onStale?.();
    }
  }

  return (
    <form ref={formRef} noValidate onSubmit={(event) => void submit(event)} className="form cancel-form" aria-label="Accept session">
      {formError && (
        <div ref={alertRef} tabIndex={-1}>
          <Alert>{formError}</Alert>
        </div>
      )}
      <TextField
        label={online ? 'Meeting link' : 'Room or place'}
        name={online ? 'meeting_link' : 'meeting_room'}
        type={online ? 'url' : 'text'}
        autoFocus
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setFieldError(undefined);
        }}
        error={fieldError}
        hint={online ? 'The student gets this link to join the online session.' : 'Where you will meet, e.g. a room number.'}
      />
      <div className="button-row">
        <Button type="submit" loading={submitting}>
          Accept the session
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>
          Back
        </Button>
      </div>
    </form>
  );
}

function DeclineForm({
  session,
  onCancel,
  onDone,
  onStale,
}: {
  session: Session;
  onCancel: () => void;
  onDone: (session: Session) => void;
  onStale?: () => void;
}) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, alertRef, signalFailure } = useFocusOnFailure();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = reason.trim();
    const problem = !text ? 'Give a reason; the student sees it.' : byteLength(text) > REASON_MAX_BYTES ? 'This reason is too long.' : undefined;
    setReasonError(problem);
    setFormError(null);
    if (problem) {
      signalFailure();
      return;
    }
    setSubmitting(true);
    try {
      onDone(await sessionsApi.decline(session.id, text));
    } catch (error) {
      setFormError(bookingError(error));
      setSubmitting(false);
      signalFailure();
      if (error instanceof ApiError && error.status === 409) onStale?.();
    }
  }

  return (
    <form ref={formRef} noValidate onSubmit={(event) => void submit(event)} className="form cancel-form" aria-label="Decline session">
      {formError && (
        <div ref={alertRef} tabIndex={-1}>
          <Alert>{formError}</Alert>
        </div>
      )}
      <TextArea
        label="Reason for declining"
        name="reason"
        autoFocus
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          setReasonError(undefined);
        }}
        error={reasonError}
        hint="The student sees this reason."
      />
      <div className="button-row">
        <Button type="submit" variant="secondary" loading={submitting}>
          Decline the session
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>
          Back
        </Button>
      </div>
    </form>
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
    const problem = !text ? 'Give a reason; the other person sees it.' : byteLength(text) > REASON_MAX_BYTES ? 'This reason is too long.' : undefined;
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
    <form ref={formRef} noValidate onSubmit={(event) => void submit(event)} className="form cancel-form" aria-label="Cancel session">
      {formError && (
        <div ref={alertRef} tabIndex={-1}>
          <Alert>{formError}</Alert>
        </div>
      )}
      {late && (
        <Alert kind="warning" title="This is a late cancellation">
          The session starts in less than {hoursText(booking.late_cancellation_hours)}. Late cancellations are recorded, and repeated
          ones are reported to your faculty coordinator.
        </Alert>
      )}
      <TextArea
        label="Reason for cancelling"
        name="reason"
        autoFocus
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          setReasonError(undefined);
        }}
        error={reasonError}
        hint="The other person sees this reason."
      />
      <div className="button-row">
        <Button type="submit" variant="secondary" loading={submitting}>
          Cancel the session
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>
          Keep it
        </Button>
      </div>
    </form>
  );
}
