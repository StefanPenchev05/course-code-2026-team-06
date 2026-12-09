import { useParams, useSearchParams } from 'react-router';
import { isNoShowStatus, NO_SHOW_STATUSES, NoShowList, type NoShowStatus } from '../features/noShowReports';
import { hoursText, usePolicy } from '../shared/policy';
import { SelectField } from '../shared/ui';

const FILTER_LABELS: Record<NoShowStatus, string> = { PENDING: 'Waiting for a decision', CONFIRMED: 'Confirmed', REJECTED: 'Rejected' };

/** /coordinator/no-show-reports (#54): no-show allegations for sessions taught in the faculty. The filter lives in the URL. */
export function CoordinatorNoShowReportsPage() {
  const Heading = useParams().id ? 'h2' : 'h1';
  const [params, setParams] = useSearchParams();
  const requested = (params.get('status') ?? '').toUpperCase();
  const status: NoShowStatus = isNoShowStatus(requested) ? requested : 'PENDING';
  const reportHours = usePolicy().policy?.attendance.no_show_report_hours;

  return (
    <section className="page coord-page">
      <header className="coord-page-heading">
        <Heading>No-show reports</Heading>
        <p>
          Participants of sessions taught in your faculty can report that the other person didn’t show up,{' '}
          {reportHours === undefined ? 'for a limited time' : `up to ${hoursText(reportHours)}`} after the session. Each report is an
          allegation that you confirm or reject. General problem reports are separate.
        </p>
      </header>
      <div className="filters">
        <SelectField
          label="Show reports"
          value={status}
          onChange={(event) => setParams(event.target.value === 'PENDING' ? {} : { status: event.target.value.toLowerCase() }, { replace: true })}
        >
          {NO_SHOW_STATUSES.map((option) => (
            <option key={option} value={option}>
              {FILTER_LABELS[option]}
            </option>
          ))}
        </SelectField>
      </div>
      <NoShowList key={status} status={status} />
    </section>
  );
}
