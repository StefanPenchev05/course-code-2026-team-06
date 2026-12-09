import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { hasRole } from '../features/auth/types';
import { BookingCalendar } from '../features/calendar/BookingCalendar';
import { CoordinatorCalendar } from '../features/calendar/CoordinatorCalendar';
import { tutorsApi } from '../features/tutors/api';
import type { TutorProfile } from '../features/tutors/types';
import { errorMessage } from '../shared/api/errors';
import { Alert, Button, PageLoader } from '../shared/ui';

export function CalendarPage() {
  const { user } = useAuth();
  return user && <BookingCalendar userId={user.id} manageAvailability={hasRole(user, 'tutor')} />;
}

export function TutorCalendarPage() {
  const { id = '' } = useParams();
  return <TutorCalendar key={id} id={id} />;
}

function TutorCalendar({ id }: { id: string }) {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [profile, setProfile] = useState<TutorProfile>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const parsed = new Date(params.get('when') ?? '');
  const preferred = Number.isFinite(+parsed) && parsed.getFullYear() >= 1900 && parsed.getFullYear() < 2200 ? parsed : undefined;

  useEffect(() => {
    const controller = new AbortController();
    tutorsApi.profile(id, controller.signal).then(
      (tutor) => { if (!controller.signal.aborted) setProfile(tutor); },
      (failure: unknown) => { if (!controller.signal.aborted) setError(failure); },
    );
    return () => controller.abort();
  }, [id, revision]);

  if (!user) return null;
  if (error) return (
    <section className="page">
      <h1>Tutor calendar unavailable</h1>
      <Alert action={<Button variant="secondary" onClick={() => { setError(undefined); setRevision((value) => value + 1); }}>Try again</Button>}>
        {errorMessage(error)}
      </Alert>
      <Link to="/tutors">Back to tutor search</Link>
    </section>
  );
  if (!profile) return <PageLoader label="Loading tutor calendar…" />;
  return <BookingCalendar userId={user.id} manageAvailability={false} tutor={profile} subjectId={params.get('subject_id')} preferred={preferred} />;
}

export function CoordinatorCalendarPage() {
  const { id = '' } = useParams();
  return <CoordinatorCalendar key={id} tutorId={id} />;
}
