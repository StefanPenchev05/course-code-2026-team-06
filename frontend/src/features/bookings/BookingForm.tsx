import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/client';
import { useFocusOnFailure } from '../../shared/hooks/useFocusOnFailure';
import { hoursText, PolicyGate, type BookingPolicy } from '../../shared/policy';
import { Alert, Button, Icon, SelectField, TextArea } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL, type SessionMode } from '../../shared/utils/datetime';
import { sessionsApi } from './api';
import { bookingError, byteLength, DESCRIPTION_MAX_BYTES, PURPOSES, purposeMinutes, startOptions } from './rules';
import type { BookedMode, Purpose, Session } from './types';

/** What the form needs to know about the tutor's offerings and the chosen free time. */
export interface BookableOffering {
  id: string;
  subject_id: string;
  subject_name: string;
}

export interface BookableWindow {
  /** The source availability slot ID. */
  id: string;
  starts_at: string;
  ends_at: string;
  allowed_mode: SessionMode;
}

/** Fields that still apply when choosing a different time with the same tutor. */
export interface BookingDraft {
  offeringId: string;
  purpose: Purpose;
  minutes: number;
  mode: BookedMode;
  description: string;
}

interface BookingFormProps {
  presentation?: 'panel' | 'dialog';
  tutorName: string;
  offerings: BookableOffering[];
  window: BookableWindow;
  /** Incremented only when the student actively chooses a time. */
  selection?: number;
  suggestedStart?: Date;
  suggestedDuration?: number;
  /** Description of how to choose another time in the host screen. */
  unavailableHint?: string;
  /** Pre-select this subject (e.g. the one the student searched for). */
  subjectId?: string | null;
  onConflict?: () => void;
  draft?: BookingDraft;
  onCancel: (draft: BookingDraft) => void;
  onBooked: (session: Session) => void;
  /**
   * The chosen time is no longer in the tutor's free times (live update, #92). The form stays
   * open with what was typed, but can't be sent until another free time is chosen.
   */
  unavailable?: boolean;
  timeZone?: string;
  /** Injected for tests. */
  now?: Date;
}

/**
 * Step 2 of booking: choose subject, purpose, length, start, mode and describe the need; then send.
 * Lengths and the minimum notice come from the server's policy (D19); the form waits for it.
 */
export function BookingForm(props: BookingFormProps) {
  return <PolicyGate>{(policy) => <BookingFields {...props} booking={policy.booking} />}</PolicyGate>;
}

function BookingFields({
  presentation = 'dialog',
  tutorName,
  offerings,
  window,
  selection,
  suggestedStart,
  suggestedDuration,
  unavailableHint,
  subjectId,
  draft,
  onConflict,
  onCancel,
  onBooked,
  unavailable = false,
  timeZone = browserTimeZone(),
  now,
  booking,
}: BookingFormProps & { booking: BookingPolicy }) {
  const [offeringId, setOfferingId] = useState(
    () => offerings.find((offering) => offering.id === draft?.offeringId)?.id ?? offerings.find((offering) => offering.subject_id === subjectId)?.id ?? offerings[0]?.id ?? '',
  );
  const [purpose, setPurpose] = useState<Purpose>(() => draft?.purpose ?? (suggestedDuration === booking.introduction_minutes[0] ? 'INTRODUCTION' : 'EXAM_PREPARATION'));
  const durations = purposeMinutes(purpose, booking);
  const [minutes, setMinutes] = useState(() => draft?.minutes ?? (suggestedDuration && durations.includes(suggestedDuration) ? suggestedDuration : durations[0]));
  const duration = durations.includes(minutes) ? minutes : durations[0];
  const [startedAt] = useState(() => now ?? new Date());
  const starts = startOptions(window, duration, booking, startedAt);
  const [start, setStart] = useState(() => suggestedStart?.toISOString() ?? '');
  const earliest = suggestedStart ? starts.find((option) => option >= suggestedStart) ?? starts[0] : starts[0];
  const startValue = starts.some((option) => option.toISOString() === start) ? start : (earliest?.toISOString() ?? '');
  const fixedMode: BookedMode | null = window.allowed_mode === 'BOTH' ? null : window.allowed_mode;
  const [mode, setMode] = useState<BookedMode>(draft?.mode ?? 'ONLINE');
  const [description, setDescription] = useState(draft?.description ?? '');
  const [descriptionError, setDescriptionError] = useState<string | undefined>();
  const [failure, setFailure] = useState<{ message: string; selection?: number } | null>(null);
  const formError = failure?.selection === selection ? failure?.message : undefined;
  const [submitting, setSubmitting] = useState(false);
  const { formRef, alertRef, signalFailure } = useFocusOnFailure();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Opening the form moves focus to it, so keyboard and screen-reader users land in the next step.
  const focusKey = selection ?? `${window.id}:${window.starts_at}`;
  useEffect(() => headingRef.current?.focus(), [focusKey]);

  const time = new Intl.DateTimeFormat(undefined, { timeZone, hour: '2-digit', minute: '2-digit' });
  const day = new Intl.DateTimeFormat(undefined, { timeZone, weekday: 'long', day: 'numeric', month: 'long' });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const text = description.trim();
    const problem = !text
      ? 'Tell the tutor briefly what you need help with.'
      : byteLength(text) > DESCRIPTION_MAX_BYTES
        ? 'This is too long. Keep it short; you can explain more in the session.'
        : undefined;
    setDescriptionError(problem);
    setFailure(null);
    if (problem || !startValue || !offeringId) {
      signalFailure();
      return;
    }
    setSubmitting(true);
    try {
      const session = await sessionsApi.request({
        offering_id: offeringId,
        availability_slot_id: window.id,
        starts_at: startValue,
        duration_minutes: duration,
        mode: fixedMode ?? mode,
        purpose,
        description: text,
      });
      onBooked(session);
    } catch (error) {
      setFailure({ message: bookingError(error), selection });
      if (error instanceof ApiError && error.status === 409) onConflict?.();
      setSubmitting(false);
      signalFailure();
    }
  }

  const panel = presentation === 'panel';
  const heading = `Book ${tutorName} on ${day.format(new Date(window.starts_at))}`;
  return (
    <section aria-labelledby="booking-heading" className="booking" data-presentation={presentation}>
      <h2 key={focusKey} id="booking-heading" ref={headingRef} tabIndex={-1}>
        {panel ? <><span className="profile-reader-text">{heading}. </span>Session details</> : heading}
      </h2>
      {panel ? (
        <dl className="request-facts">
          <div><dt><Icon name="calendar" />Date</dt><dd>{day.format(new Date(startValue || window.starts_at))}</dd></div>
          {offerings.length === 1 && <div><dt><Icon name="book" />Subject</dt><dd>{offerings[0].subject_name}</dd></div>}
          {fixedMode && <div><dt><Icon name="people" />Format</dt><dd>{MODE_LABEL[fixedMode]}</dd></div>}
        </dl>
      ) : <p className="booking__window">
        Available {time.format(new Date(window.starts_at))}–{time.format(new Date(window.ends_at))} · {timeZone}
      </p>}
      <form ref={formRef} noValidate onSubmit={(event) => void handleSubmit(event)} className="form">
        {formError && (
          <div ref={alertRef} tabIndex={-1}>
            <Alert>{formError}</Alert>
          </div>
        )}
        {unavailable && (
          <Alert kind="warning" title="This time is no longer free">
            {unavailableHint ?? 'The tutor’s free times just changed. Choose another free time above; what you typed here is kept.'}
          </Alert>
        )}
        {offerings.length > 1 && (
          <SelectField label="Subject" name="offering" value={offeringId} onChange={(e) => setOfferingId(e.target.value)}>
            {offerings.map((offering) => (
              <option key={offering.id} value={offering.id}>
                {offering.subject_name}
              </option>
            ))}
          </SelectField>
        )}
        {!panel && offerings.length === 1 && (
          <p>
            <strong>Subject:</strong> {offerings[0].subject_name}
          </p>
        )}
        <div className="filters__row">
          <SelectField label="Purpose" name="purpose" value={purpose} onChange={(e) => setPurpose(e.target.value as Purpose)}>
            {PURPOSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Length"
            name="duration"
            value={String(duration)}
            onChange={(e) => setMinutes(Number(e.target.value))}
            hint={durations.length === 1 && purpose === 'INTRODUCTION' ? `An introduction is always ${durations[0]} minutes.` : undefined}
          >
            {durations.map((value) => (
              <option key={value} value={value}>
                {value} minutes
              </option>
            ))}
          </SelectField>
          {starts.length > 0 && (
            <SelectField label="Start" name="start" value={startValue} onChange={(e) => setStart(e.target.value)}>
              {starts.map((option) => (
                <option key={option.toISOString()} value={option.toISOString()}>
                  {time.format(option)}–{time.format(new Date(option.getTime() + duration * 60 * 1000))}
                </option>
              ))}
            </SelectField>
          )}
          {fixedMode ? !panel && (
            <p>
              <strong>Where:</strong> {MODE_LABEL[fixedMode]}
            </p>
          ) : (
            <SelectField label="Where" name="mode" value={mode} onChange={(e) => setMode(e.target.value as BookedMode)}>
              <option value="ONLINE">{MODE_LABEL.ONLINE}</option>
              <option value="ONSITE">{MODE_LABEL.ONSITE}</option>
            </SelectField>
          )}
        </div>
        {starts.length === 0 && (
          <Alert kind="info">
            A {duration}-minute session doesn’t fit in this free time (sessions need at least {hoursText(booking.min_notice_hours)}’
            notice). Choose a shorter length or another time.
          </Alert>
        )}
        <TextArea
          label="What do you need help with?"
          name="description"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            setDescriptionError(undefined);
          }}
          error={descriptionError}
          hint={panel ? 'Only you and the tutor see this.' : 'For example the topic, exercise or exam. Only you and the tutor see this.'}
          placeholder={panel ? 'Topics, exercises or questions for your tutor' : undefined}
        />
        {!panel && startValue && !unavailable && (
          <p className="booking__summary">
            <strong>Your request</strong>
            <span>{day.format(new Date(startValue))} · {time.format(new Date(startValue))} · {duration} min · {MODE_LABEL[fixedMode ?? mode]}</span>
            <span className="muted">The tutor will confirm or decline it. Cancelling less than {hoursText(booking.late_cancellation_hours)} before the start counts as late.</span>
          </p>
        )}
        <div className="button-row">
          <Button type="submit" loading={submitting} disabled={starts.length === 0 || unavailable}>
            {panel && <Icon name="calendar" />}Send request
          </Button>
          <Button variant="secondary" onClick={() => onCancel({ offeringId, purpose, minutes: duration, mode: fixedMode ?? mode, description })} disabled={submitting}>
            Choose another time
          </Button>
        </div>
        {panel && <div className="request-guidance"><Icon name="clock" /><div>
          <strong>Tutor confirmation required</strong>
          <p>Your tutor will review your request. Cancelling less than {hoursText(booking.late_cancellation_hours)} before the start counts as late.</p>
        </div></div>}
      </form>
    </section>
  );
}
