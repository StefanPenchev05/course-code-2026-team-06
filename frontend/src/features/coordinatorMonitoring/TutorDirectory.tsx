import { useCallback } from 'react';
import { Link, useLocation } from 'react-router';
import { errorMessage } from '../../shared/api/errors';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { usePolicy } from '../../shared/policy';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, LiveAnnouncement, ContentSkeleton } from '../../shared/ui';
import { useAuth } from '../auth/AuthContext';
import { AcademicFilters } from '../catalog/AcademicFilters';
import { useAcademicSelection } from '../catalog/useAcademicSelection';
import { monitoringApi } from './api';
import { hoursText, MONITORING_EVENTS, ratingText } from './rules';

/**
 * Tutors of the coordinator's faculty, filtered by program and subject. The filters
 * live in the URL (?program_id=&subject_id=) so they survive opening a tutor and going back.
 */
export function TutorDirectory() {
  const { user } = useAuth();
  const s = useAcademicSelection(user?.coordinator_faculty_id ?? '');
  return <>
    <AcademicFilters selection={s} facultyLocked/>
    {!s.waiting && <TutorList key={s.programId + '|' + s.subjectId} programId={s.program?.id ?? ''} subjectId={s.subject?.id ?? ''}/>}
  </>;
}

function TutorList({ programId, subjectId }: { programId: string; subjectId: string }) {
  const {search} = useLocation();
  const fetchTutors = useCallback(
    (offset: number, signal?: AbortSignal) => monitoringApi.tutors({ programId, subjectId }, offset, signal),
    [programId, subjectId],
  );
  const { state, reload, refresh, change, loadMore, loadingMore, moreError } = usePagedList(fetchTutors);
  const maxRating = usePolicy().policy?.feedback.max_rating;
  // Totals, ratings and newly approved tutors update in place; the filters stay (#93).
  useLiveRefresh(MONITORING_EVENTS, refresh);

  if (state.status === 'loading') return <ContentSkeleton layout="table" label="Loading tutors…" />;
  if (state.status === 'error') {
    return (
      <Alert
        action={
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        }
      >
        {errorMessage(state.error)}
      </Alert>
    );
  }
  const announcement = <LiveAnnouncement change={change} noun={['tutor', 'tutors']} />;
  if (state.items.length === 0) {
    return (
      <>
        {announcement}
        <p>{programId || subjectId ? 'No tutors match these filters.' : 'Your faculty has no approved tutors yet.'}</p>
      </>
    );
  }

  return (
    <>
      {announcement}
      <table className="faculty-directory" aria-label="Tutors">
        <thead><tr>{['Tutor', 'Study program', 'Teaching activity', 'Rating', 'Status'].map(label =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          {state.items.map(tutor => (
            <tr key={tutor.id}>
              <th scope="row"><Link to={`/coordinator/tutors/${tutor.id}${search}`}>{tutor.name}</Link></th>
              <td>{tutor.program_name}</td>
              <td>{tutor.completed_sessions} completed {tutor.completed_sessions === 1 ? 'session' : 'sessions'} · {hoursText(tutor.hours_taught)} h taught</td>
              <td>{ratingText(tutor.average_rating, tutor.rating_count, maxRating)}</td>
              <td><ActiveBadge active={tutor.active}/></td>
            </tr>
          ))}
        </tbody>
      </table>
      {moreError !== null && <Alert>{errorMessage(moreError)}</Alert>}
      {state.hasMore && (
        <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
          Show more tutors
        </Button>
      )}
    </>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <span className={`badge badge--${active ? 'active' : 'inactive'}`}>{active ? 'Active' : 'Not bookable'}</span>;
}
