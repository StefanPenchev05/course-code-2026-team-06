import { useEffect, useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { daysText, PolicyGate, type Policy } from '../../shared/policy';
import { Alert, Button, SelectField, Spinner } from '../../shared/ui';
import { sponsorReportsApi } from './api';
import { averageText, createError, formatDate, periodText, reportNote, semesterLabel, sponsorLabel } from './rules';
import type { SponsorReport, SponsorReportOptions } from './types';

type OptionsLoad =
  | { attempt: number; status: 'ready'; options: SponsorReportOptions }
  | { attempt: number; status: 'error'; message: string };

/** Sponsor reports of the coordinator's faculty (FR21, D17): make a new one and download stored ones. */
export function SponsorReports() {
  const { state, reload, loadMore, loadingMore, moreError } = usePagedList(sponsorReportsApi.list);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<SponsorReport | null>(null);

  // The texts and the report notes name the policy's numbers (D19).
  return (
    <PolicyGate>
      {(policy) => (
        <>
          <Button
            aria-expanded={creating}
            variant={creating ? 'link' : 'primary'}
            onClick={() => setCreating(!creating)}
          >
            {creating ? 'Cancel' : 'New report'}
          </Button>
          {creating && (
            <NewReportForm
              policy={policy}
              onCreated={(report) => {
                setCreated(report);
                setCreating(false);
                reload();
              }}
            />
          )}
          {created && !creating && (
            <Alert kind="success">
              Report created for {created.sponsor_name}, {created.semester_name}. Download it from the list below.
            </Alert>
          )}

          {state.status === 'loading' && <Spinner label="Loading sponsor reports…" />}
          {state.status === 'error' && (
            <Alert
              action={
                <Button variant="secondary" onClick={reload}>
                  Try again
                </Button>
              }
            >
              {errorMessage(state.error)}
            </Alert>
          )}
          {state.status === 'ready' && state.items.length === 0 && <p>Your faculty has no sponsor reports yet.</p>}
          {state.status === 'ready' && state.items.length > 0 && (
            <>
              <ul className="card-list" aria-label="Sponsor reports">
                {state.items.map((report) => (
                  <ReportCard key={report.id} report={report} policy={policy} />
                ))}
              </ul>
              {moreError !== null && <Alert>{errorMessage(moreError)}</Alert>}
              {state.hasMore && (
                <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
                  Show more
                </Button>
              )}
            </>
          )}
        </>
      )}
    </PolicyGate>
  );
}

function ReportCard({ report, policy }: { report: SponsorReport; policy: Policy }) {
  const note = reportNote(report, policy.sponsor_reports.minimum_group);
  return (
    <li className="card">
      <div className="session__head">
        <h3>
          {report.sponsor_name} · {report.semester_name}
        </h3>
        <a
          className="button button--secondary"
          href={sponsorReportsApi.exportUrl(report.id)}
          download
          aria-label={`Download CSV: ${report.sponsor_name}, ${report.semester_name}`}
        >
          Download CSV
        </a>
      </div>
      <p className="card__meta">
        {report.faculty_name} · {periodText(report)} · Created {formatDate(report.created_at)}
      </p>
      {!report.figures_hidden && (
        <dl className="stats sponsor-report__figures">
          <div className="stats__item">
            <dt>Active users</dt>
            <dd>{report.active_users}</dd>
          </div>
          <div className="stats__item">
            <dt>Sessions held</dt>
            <dd>{report.sessions_held}</dd>
          </div>
          <div className="stats__item">
            <dt>Average rating</dt>
            <dd className={report.average_rating === null ? 'stats__empty' : undefined}>
              {averageText(report.average_rating, policy.feedback.max_rating)}
            </dd>
          </div>
        </dl>
      )}
      {note && (
        <p className="sponsor-report__note">
          <strong>Withheld for privacy</strong> · <span>{note}</span>
        </p>
      )}
    </li>
  );
}

function NewReportForm({ onCreated, policy }: { onCreated: (report: SponsorReport) => void; policy: Policy }) {
  const delay = daysText(policy.sponsor_reports.delay_days);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<OptionsLoad | null>(null);
  const [sponsorId, setSponsorId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [showProblems, setShowProblems] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    sponsorReportsApi.options(controller.signal).then(
      (options) => setLoad({ attempt, status: 'ready', options }),
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({ attempt, status: 'error', message: errorMessage(error) });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const current = load?.attempt === attempt ? load : null;
  if (!current) return <Spinner label="Loading sponsors and semesters…" />;
  if (current.status === 'error') {
    return (
      <Alert
        title="The sponsors and semesters could not be loaded"
        action={
          <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        }
      >
        {current.message}
      </Alert>
    );
  }
  const { sponsors, semesters } = current.options;
  if (sponsors.length === 0) {
    return <Alert kind="info">No sponsor is registered yet. The Tutti operators add sponsors.</Alert>;
  }
  if (semesters.length === 0) {
    return (
      <Alert kind="info">No semester can be reported yet. A semester can be reported {delay} after it ends.</Alert>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setShowProblems(true);
    if (!sponsorId || !semesterId) return;
    setSubmitting(true);
    setFailure(null);
    try {
      const report = await sponsorReportsApi.create(sponsorId, semesterId);
      setSponsorId('');
      setSemesterId('');
      setShowProblems(false);
      onCreated(report);
    } catch (error) {
      setFailure(createError(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form" aria-label="New sponsor report" noValidate onSubmit={(event) => void submit(event)}>
      <div className="filters__row">
        <SelectField
          label="Sponsor"
          value={sponsorId}
          onChange={(event) => setSponsorId(event.target.value)}
          error={showProblems && !sponsorId ? 'Choose a sponsor.' : undefined}
        >
          <option value="">Choose a sponsor</option>
          {sponsors.map((sponsor) => (
            <option key={sponsor.id} value={sponsor.id}>
              {sponsorLabel(sponsor)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Semester"
          hint={`Whole semesters that ended at least ${delay} ago.`}
          value={semesterId}
          onChange={(event) => setSemesterId(event.target.value)}
          error={showProblems && !semesterId ? 'Choose a semester.' : undefined}
        >
          <option value="">Choose a semester</option>
          {semesters.map((semester) => (
            <option key={semester.id} value={semester.id}>
              {semesterLabel(semester)}
            </option>
          ))}
        </SelectField>
      </div>
      {failure && <Alert>{failure}</Alert>}
      <div className="button-row">
        <Button type="submit" loading={submitting}>
          Create report
        </Button>
      </div>
    </form>
  );
}
