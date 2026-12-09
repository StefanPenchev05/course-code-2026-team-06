import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/client';
import { errorMessage, noLongerVisible } from '../../shared/api/errors';
import { useFocusOnFailure } from '../../shared/hooks/useFocusOnFailure';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, ConfirmAction, Icon, PageLoader, TextArea } from '../../shared/ui';
import { applicationsApi } from './api';
import { ApplicationStatusBadge } from './ApplicationStatusBadge';
import { STATUS_LABELS } from './status';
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
  if (decision === 'approve' && error instanceof ApiError && error.status === 422 && error.message.includes('current program')) {
    return "The student's current study program no longer includes this subject, so it can't be approved. Reject it with a reason instead.";
  }
  return errorMessage(error, {
    404: 'This application is no longer available to you. The student may have moved to another faculty.',
    409: 'This application was already decided, or the student has moved to another faculty. The page now shows its current state.',
  });
}

interface DecisionPanelProps {
  onApprove: () => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}

/** Approve (asks once, via ConfirmAction) or reject (with a required reason the student will see). */
function DecisionPanel({ onApprove, onReject }: DecisionPanelProps) {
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
          hint="The student sees this reason in Tutti and in the decision email."
          name="rejection-reason"
          rows={4}
          autoFocus
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={reasonError}
        />
        <div className="button-row">
          <Button type="submit" loading={busy}>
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
    <div className="button-row">
      <ConfirmAction
        label="Approve"
        question="Approve this application? The subject is added to the student's tutor profile."
        confirmLabel="Yes, approve"
        onConfirm={onApprove}
      />
      <Button variant="link" onClick={() => setRejecting(true)}>
        Reject
      </Button>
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
  const [tab, setTab] = useState<'details' | 'activity'>('details');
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
  async function decide(decision: Decision, reason: string): Promise<void> {
    setDecisionError(null);
    try {
      if (decision === 'approve') await applicationsApi.approve(id);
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
        : 'Application rejected. The student will get an email with your reason.',
    );
    setVersion((current) => current + 1);
  }

  if (load.status === 'loading') {
    return (
      <>
        <PageLoader label="Loading application…" />
      </>
    );
  }

  if (load.status === 'error') {
    return (
      <>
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
      <div className="applicant-identity">
        <span className="applicant-identity__icon"><Icon name="people" /></span>
        <div><h3>Applicant {applicantReference(application.student_id)}</h3>
          <p>Submitted <time dateTime={application.submitted_at}>{formatDateTime(application.submitted_at)}</time></p>
        </div>
        <ApplicationStatusBadge status={application.status} />
      </div>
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

      <div className="application-record__tabs" role="tablist" aria-label="Tutor application information">
        {(['details', 'activity'] as const).map((value) => (
          <button type="button" key={value} id={`case-tab-${value}`} role="tab" aria-selected={value === tab}
            aria-controls={`case-panel-${value}`} tabIndex={value === tab ? 0 : -1} onClick={() => setTab(value)}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === 'Home' ? 'details' : event.key === 'End' ? 'activity' : value === 'details' ? 'activity' : 'details';
              setTab(next);
              document.getElementById(`case-tab-${next}`)?.focus();
            }}>{value === 'details' ? 'Application details' : 'Activity'}</button>
        ))}
      </div>
      <section id="case-panel-details" className="application-record__panel" role="tabpanel"
        aria-labelledby="case-tab-details" hidden={tab !== 'details'} tabIndex={0}>
        <div className="case-evidence-row">
          <Icon name="book" /><div><h3>Requested course</h3><span className="course-tag">{application.subject_name}</span></div>
        </div>
        <div className="case-evidence-row">
          <Icon name="report" /><div><h3>Motivation</h3><p className="case-statement preserve-lines">{application.description}</p></div>
        </div>
        <div className="case-evidence-row">
          <Icon name="academy" /><div><h3>Qualification grade</h3><strong>{application.grade} / 20</strong>
            <p className="muted">Visible to faculty coordinators.</p>
          </div>
        </div>
        {application.rejection_reason && <div className="case-evidence-row">
          <Icon name="report" /><div><h3>Rejection reason</h3><p className="preserve-lines">{application.rejection_reason}</p></div>
        </div>}
      </section>
      <section id="case-panel-activity" className="application-record__panel" role="tabpanel"
        aria-labelledby="case-tab-activity" hidden={tab !== 'activity'} tabIndex={0}>
        <div className="case-evidence-row"><Icon name="clock" /><div>
          <h3>Application submitted</h3><time dateTime={application.submitted_at}>{formatDateTime(application.submitted_at)}</time>
        </div></div>
        {application.reviewed_at && <div className="case-evidence-row"><Icon name="verify" /><div>
          <h3>{STATUS_LABELS[application.status]}</h3><time dateTime={application.reviewed_at}>{formatDateTime(application.reviewed_at)}</time>
        </div></div>}
      </section>
      {application.status === 'PENDING' && !success && <section className="application-record__decision" aria-label="Decision">
        <DecisionPanel onApprove={() => decide('approve', '')} onReject={(reason) => decide('reject', reason)} />
      </section>}
    </>
  );
}
