import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/client';
import { errorMessage, noLongerVisible } from '../../shared/api/errors';
import { useFocusOnFailure } from '../../shared/hooks/useFocusOnFailure';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, ConfirmAction, PageLoader, TextArea, TextField } from '../../shared/ui';
import { TranscriptEvidence } from './TranscriptEvidence';
import { byteLength } from './validation';
import { API_BASE } from '../../shared/api/client';
import { applicationsApi } from './api';
import { ApplicationStatusBadge } from './ApplicationStatusBadge';
import { applicantReference, formatDateTime } from './format';
import type { ApplicationReviewDetail } from './types';
import { validateRejectionReason } from './validation';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; application: ApplicationReviewDetail };

type Decision = 'approve' | 'reject';

function loadErrorMessage(error: unknown): string {
  // 404 = not in this coordinator's faculty (or doesn't exist); 422 = malformed ID in the URL.
  return errorMessage(error, {
    404: "This application doesn't exist or belongs to another faculty.",
    422: "This application doesn't exist or belongs to another faculty.",
  });
}

function decisionErrorMessage(error: unknown, decision: Decision): string {
  if (
    decision === 'approve' &&
    error instanceof ApiError &&
    error.status === 422 &&
    error.message.includes('current program')
  ) {
    return "The student's current study program no longer includes this subject, so it can't be approved. Reject it with a reason instead.";
  }
  if (decision === 'approve' && error instanceof ApiError && error.status === 422)
    return 'Check the verified grade and verification note. Approval requires an eligible grade.';
  return errorMessage(error, {
    404: 'This application is no longer available to you. The student may have moved to another faculty.',
    409: 'This application was already decided, or the student has moved to another faculty. The page now shows its current state.',
  });
}

interface DecisionPanelProps {
  application: ApplicationReviewDetail;
  onApprove: (note?: string, grade?: string) => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}

/** Approve (asks once, via ConfirmAction) or reject (with a required reason the student will see). */
function DecisionPanel({ onApprove, onReject, application }: DecisionPanelProps) {
  const [note, setNote] = useState('');
  const [grade, setGrade] = useState('');
  const [noteError, setNoteError] = useState('');
  const needsNote = Boolean(application.transcript && application.transcript.extraction_result !== 'MATCH');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const { formRef, signalFailure } = useFocusOnFailure();

  async function handleReject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = validateRejectionReason(reason);
    setReasonError(error);
    if (error) {
      signalFailure();
      return;
    }
    setBusy(true);
    try {
      await onReject(reason.trim());
    } catch {
      // ApplicationReview already shows what went wrong; keep the reason so it can be sent again.
    } finally {
      setBusy(false);
    }
  }

  if (rejecting) {
    return (
      <form ref={formRef} noValidate className="form" onSubmit={(event) => void handleReject(event)}>
        <TextArea
          label="Reason for rejecting"
          hint="The student can read this reason in Tutti."
          name="rejection-reason"
          rows={4}
          autoFocus
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={reasonError}
        />
        <div className="button-row">
          <Button type="submit" variant="danger" loading={busy}>
            Reject application
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setRejecting(false)}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="form">
      {application.transcript && (
        <>
          <TextArea
            label={needsNote ? 'Verification note (required for approval)' : 'Verification note (optional)'}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            error={noteError}
            hint="Record how you verified the selected subject and its eligible grade."
          />
          <TextField
            label="Independently verified grade"
            inputMode="decimal"
            value={grade}
            onChange={(event) => setGrade(event.target.value)}
            placeholder={application.grade}
            hint={`Leave blank to confirm the declared grade of ${application.grade} / 20. Reject if the verified grade is below the eligibility threshold.`}
          />
        </>
      )}
      <div className="button-row">
        <ConfirmAction
          label="Approve"
          question="Approve this application? The subject is added to the student's tutor profile."
          confirmLabel="Yes, approve"
          onConfirm={async () => {
            if ((needsNote && !note.trim()) || byteLength(note.trim()) > 2000) {
              setNoteError('Enter a verification note of 1–2000 bytes.');
              throw new Error('Verification note required');
            }
            setNoteError('');
            await onApprove(note.trim(), grade.trim().replace(',', '.'));
          }}
        />
        <Button variant="outline" onClick={() => setRejecting(true)}>
          Reject
        </Button>
      </div>
    </div>
  );
}

/**
 * Coordinator review of one application (GET /coordinator/tutor-applications/{id}),
 * with the private grade and the decision actions. Render it with key={id}.
 */
export function ApplicationReview({ id }: { id: string }) {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [version, setVersion] = useState(0);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [decidedElsewhere, setDecidedElsewhere] = useState(false);
  // The decision buttons are at the bottom; move focus up to the error so it is seen and announced.
  const { alertRef, signalFailure } = useFocusOnFailure();

  // Live refresh (#93): another coordinator's decision shows up in place. A reason being
  // typed stays while the application is still pending. If it is no longer visible to this
  // coordinator (e.g. the student moved faculty), the private details are dropped.
  useLiveRefresh(
    ['tutor_application.changed'],
    () => {
      const wasPending = load.status === 'ready' && load.application.status === 'PENDING';
      applicationsApi.reviewDetail(id).then(
        (application) => {
          setLoad((previous) => (previous.status === 'ready' ? { status: 'ready', application } : previous));
          if (wasPending && application.status !== 'PENDING') setDecidedElsewhere(true);
        },
        (error: unknown) => {
          if (noLongerVisible(error)) setLoad({ status: 'error', error });
        },
      );
    },
    { entityId: id },
  );

  useEffect(() => {
    const controller = new AbortController();
    applicationsApi.reviewDetail(id, controller.signal).then(
      (application) => setLoad({ status: 'ready', application }),
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({ status: 'error', error });
      },
    );
    return () => controller.abort();
  }, [id, version]);

  function retry() {
    setLoad({ status: 'loading' });
    setVersion((current) => current + 1);
  }

  /** Sends the decision. Throws on failure so the panel keeps the choice open. */
  async function decide(decision: Decision, reason: string, grade?: string): Promise<void> {
    setDecisionError(null);
    try {
      if (decision === 'approve') await applicationsApi.approve(id, reason, grade);
      else await applicationsApi.reject(id, reason);
    } catch (error) {
      setDecisionError(decisionErrorMessage(error, decision));
      signalFailure();
      // A conflict means the state changed elsewhere: show the current state.
      if (error instanceof ApiError && error.status === 409) setVersion((current) => current + 1);
      throw error;
    }
    setSuccess(
      decision === 'approve'
        ? "Application approved. The subject was added to the student's tutor profile, and they will get an email."
        : 'Application rejected. The student can read your reason in Tutti.',
    );
    setVersion((current) => current + 1);
  }

  if (load.status === 'loading') {
    return (
      <>
        <h1>Tutor application</h1>
        <PageLoader label="Loading application…" />
      </>
    );
  }

  if (load.status === 'error') {
    return (
      <>
        <h1>Tutor application</h1>
        <Alert
          action={
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          }
        >
          {loadErrorMessage(load.error)}
        </Alert>
      </>
    );
  }

  const application = load.application;

  return (
    <>
      <h1>Application to tutor {application.subject_name}</h1>
      {success && <Alert kind="success">{success}</Alert>}
      {decidedElsewhere && !success && !decisionError && (
        <Alert kind="info" title="Decided in the meantime">
          This application was decided elsewhere while you had it open, for example in another tab. The page now shows
          its current state.
        </Alert>
      )}
      {decisionError && (
        <div ref={alertRef} tabIndex={-1}>
          <Alert>{decisionError}</Alert>
        </div>
      )}

      <dl className="details">
        <dt>Status</dt>
        <dd>
          <ApplicationStatusBadge status={application.status} />
        </dd>
        <dt>Applicant ref.</dt>
        <dd>{applicantReference(application.student_id)}</dd>
        <dt>Submitted</dt>
        <dd>{formatDateTime(application.submitted_at)}</dd>
        {application.reviewed_at && (
          <>
            <dt>Decided</dt>
            <dd>{formatDateTime(application.reviewed_at)}</dd>
          </>
        )}

        {application.rejection_reason && (
          <>
            <dt>Rejection reason</dt>
            <dd className="preserve-lines">{application.rejection_reason}</dd>
          </>
        )}
      </dl>
      <h2>Academic evidence</h2>
      <dl className="transcript-comparison">
        <div>
          <dt>Declared grade</dt>
          <dd>{application.grade} / 20</dd>
        </div>
        {application.transcript && (
          <div>
            <dt>Extracted grade</dt>
            <dd>
              {application.transcript.extracted_grade === null
                ? 'Requires manual verification'
                : application.transcript.extracted_grade + ' / 20'}
            </dd>
          </div>
        )}
      </dl>
      <TranscriptEvidence evidence={application.transcript} showGrade={false} />
      {application.transcript?.uploaded_at && (
        <p className="muted">
          Uploaded {formatDateTime(application.transcript.uploaded_at)} ·{' '}
          {Math.ceil(application.transcript.file_size_bytes / 1024)} KiB
        </p>
      )}
      {application.transcript?.file_available && (
        <a href={API_BASE + '/coordinator/tutor-applications/' + encodeURIComponent(id) + '/transcript'} download>
          Download original PDF
        </a>
      )}
      {application.verified_grade && <p>Verified grade · {application.verified_grade} / 20</p>}
      {application.verification_note && (
        <p className="preserve-lines">Verification note · {application.verification_note}</p>
      )}
      <p className="muted">
        The applicant declared this grade. Confirm the academic evidence through your faculty’s approved review process
        before deciding.
      </p>

      <h2>Why they want to tutor this subject</h2>
      <p className="preserve-lines">{application.description}</p>

      {application.status === 'PENDING' && !success && (
        <section aria-labelledby="decision-heading">
          <h2 id="decision-heading">Decision</h2>
          <DecisionPanel
            application={application}
            onApprove={(note, grade) => decide('approve', note || '', grade)}
            onReject={(reason) => decide('reject', reason)}
          />
        </section>
      )}
    </>
  );
}
