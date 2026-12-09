import { useCallback } from 'react';
import { NavLink, useSearchParams } from 'react-router';
import { errorMessage } from '../../shared/api/errors';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, Icon, LiveAnnouncement, SelectField, Spinner } from '../../shared/ui';
import { applicationsApi } from './api';
import { ApplicationStatusBadge } from './ApplicationStatusBadge';
import { applicantReference, formatDateTime } from './format';
import { APPLICATION_STATUSES, STATUS_LABELS } from './status';
import type { ApplicationStatus } from './types';
import { usePagedList } from './usePagedList';

const EMPTY_MESSAGES: Record<ApplicationStatus, string> = {
  PENDING: 'No applications are waiting for review.',
  APPROVED: 'No approved applications yet.',
  REJECTED: 'No rejected applications.',
};

export function ApplicationQueue({ status }: { status: ApplicationStatus }) {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const course = params.get('course') ?? '';
  const fetchQueue = useCallback(
    (offset: number, signal?: AbortSignal) => applicationsApi.queue(status, offset, signal),
    [status],
  );
  const { state, reload, refresh, change, loadMore, loadingMore, moreError } = usePagedList(fetchQueue);
  useLiveRefresh(['tutor_application.changed'], refresh);

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'status') next.delete('course');
    setParams(next, { replace: true });
  }
  const items = state.status === 'ready' ? state.items : [];
  const courses = new Map(items.map((item) => [item.subject_id, item.subject_name]));
  const search = query.trim().toLowerCase();
  const visible = items.filter((item) => (!course || item.subject_id === course) &&
    (!search || item.subject_name.toLowerCase().includes(search) || applicantReference(item.student_id).toLowerCase().includes(search)));
  const suffix = params.toString();
  return (
    <>
      <div className="case-filters">
        <label className="case-search"><Icon name="search" />
          <input type="search" aria-label="Search applications by course or applicant reference" placeholder="Search applications"
            value={query} onChange={(event) => setFilter('q', event.target.value)} />
        </label>
        <SelectField label="Course" value={course} onChange={(event) => setFilter('course', event.target.value)}>
          <option value="">All courses</option>
          {course && !courses.has(course) && <option value={course}>Selected course</option>}
          {[...courses].sort((a,b) => a[1].localeCompare(b[1])).map(([id,name]) => <option key={id} value={id}>{name}</option>)}
        </SelectField>
        <SelectField label="Status" value={status} onChange={(event) => setFilter('status', event.target.value === 'PENDING' ? '' : event.target.value)}>
          {APPLICATION_STATUSES.map((value) => <option key={value} value={value}>{value === 'PENDING' ? 'Pending' : STATUS_LABELS[value]}</option>)}
        </SelectField>
      </div>
      <LiveAnnouncement change={change} noun={['application', 'applications']} />
      {state.status === 'loading' && <Spinner label="Loading applications…" />}
      {state.status === 'error' && <Alert action={<Button variant="secondary" onClick={reload}>Try again</Button>}>{errorMessage(state.error)}</Alert>}
      {state.status === 'ready' && (
        <>
          {visible.length > 0 ? (
            <table className="case-table" aria-label="Tutor applications" role="table">
              <thead><tr><th scope="col">Applicant</th><th scope="col">Course</th><th scope="col">Submitted</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item.id}>
                    <td><span className="case-table__person"><Icon name="people" /><strong>{applicantReference(item.student_id)}</strong></span></td>
                    <td><NavLink state={{ fromQueue: true }} to={`/coordinator/tutor-applications/${item.id}${suffix ? '?' + suffix : ''}`}>{item.subject_name}</NavLink></td>
                    <td><time dateTime={item.submitted_at}>{formatDateTime(item.submitted_at)}</time></td>
                    <td><ApplicationStatusBadge status={item.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="coord-empty">{items.length ? 'No matching applications in the loaded records.' : EMPTY_MESSAGES[status]}</p>}
          <div className="case-table__footer">
            <span>{visible.length} {visible.length === 1 ? 'application' : 'applications'} shown{state.hasMore && ' · Filters apply to loaded records'}</span>
            {state.hasMore && <Button variant="secondary" loading={loadingMore} onClick={loadMore}>Show more applications</Button>}
          </div>
        </>
      )}
      {moreError !== null && <Alert>{errorMessage(moreError)}</Alert>}
    </>
  );
}
