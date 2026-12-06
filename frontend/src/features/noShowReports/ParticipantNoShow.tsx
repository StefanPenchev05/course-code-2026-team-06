import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { useFocusOnFailure } from '../../shared/hooks/useFocusOnFailure';
import { hoursText, usePolicy } from '../../shared/policy';
import { Alert, Button, TextArea } from '../../shared/ui';
import { noShowApi } from './api';
import { NOTE_MAX_BYTES } from './rules';

export function ParticipantNoShow({ sessionId, endsAt, now = new Date() }: {
  sessionId: string;
  endsAt: string;
  now?: Date;
}) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const { formRef, alertRef, signalFailure } = useFocusOnFailure();
  const { policy } = usePolicy();
  // Reports are open from the scheduled end until the policy's window after it (FR18, D19).
  const reportHours = policy?.attendance.no_show_report_hours;
  const hoursSinceEnd = (+now - Date.parse(endsAt)) / 3_600_000;
  if (reportHours === undefined || !Number.isFinite(hoursSinceEnd) || hoursSinceEnd < 0 || hoursSinceEnd > reportHours) return null;
  const reportWindow = hoursText(reportHours);
  if (sent) return <Alert kind="success" title="No-show report sent">The coordinator will review what happened.</Alert>;
  if (!open) return <Button variant="link" onClick={() => setOpen(true)}>Report a no-show</Button>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = description.trim();
    setFailure(undefined);
    if (!text || new TextEncoder().encode(text).length > NOTE_MAX_BYTES || text.includes('\u0000')) {
      setFieldError('Describe what happened in up to 2,000 bytes.');
      signalFailure();
      return;
    }
    setFieldError(undefined);
    setSubmitting(true);
    try {
      await noShowApi.submit(sessionId, text);
      setSent(true);
    } catch (error) {
      setFailure(errorMessage(error, {
        404: 'This session is unavailable.',
        409: 'You may have already reported this no-show, or the session is no longer eligible.',
        422: `Reports must be sent within ${reportWindow} after the scheduled end.`,
      }));
      signalFailure();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form ref={formRef} noValidate className="form" aria-label="Report a no-show" onSubmit={(event) => void submit(event)}>
      {failure && <div ref={alertRef} tabIndex={-1}><Alert>{failure}</Alert></div>}
      <TextArea
        label="What happened?"
        autoFocus
        value={description}
        onChange={(event) => {
          setDescription(event.target.value);
          setFieldError(undefined);
        }}
        error={fieldError}
        hint="The coordinator for the tutor’s faculty will review this report."
      />
      <div className="button-row">
        <Button type="submit" loading={submitting}>Send no-show report</Button>
        <Button variant="link" disabled={submitting} onClick={() => setOpen(false)}>Back</Button>
      </div>
    </form>
  );
}
