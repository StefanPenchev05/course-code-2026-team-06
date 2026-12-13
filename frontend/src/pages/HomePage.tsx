import { ArrowRight, BookOpen, GraduationCap, History, CalendarPlus } from 'lucide-react';
import { TaskLink } from '../shared/components/Workspace';
import { HomeSessions } from '../features/bookings/HomeSessions';
import { SubjectSearch } from '../features/catalog';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { ResubmitForm } from '../features/auth/ResubmitForm';
import { hasRole } from '../features/auth/types';
import { Alert } from '../shared/ui';

function VerificationNotice() {
  const { user } = useAuth();
  if (!user || hasRole(user, 'coordinator')) return null;

  switch (user.verification_status) {
    case 'PENDING':
      return (
        <Alert kind="info" title="Your registration is waiting for approval">
          A coordinator from your faculty will check your student details. You can book tutors once you're approved.
        </Alert>
      );
    case 'REJECTED':
      return (
        <>
          <Alert kind="warning" title="Your registration was not approved">
            {user.rejection_reason && <p>Reason: {user.rejection_reason}</p>}
            <p>You can correct your details below and send them again.</p>
          </Alert>
          <ResubmitForm user={user} />
        </>
      );
    default:
      return null;
  }
}

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  if (!user) return null;

  if (hasRole(user, 'coordinator') && !user.verified_student) return <Navigate to="/coordinator" replace />;
  const tutor = hasRole(user, 'tutor');
  return (
    <section className="page">
      <header className="welcome">
        <span className="eyebrow">
          {new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
        </span>
        <h1>Welcome, {user.name}</h1>
        {user.verified_student && (
          <Link className="button button--primary" to="/tutors">
            Find a tutor <ArrowRight size={17} aria-hidden />
          </Link>
        )}
      </header>
      <VerificationNotice />
      {user.verified_student && (
        <div className="dashboard">
          <section className="subjects">
            <h2>Subjects in your program</h2>
            <p>Choose a subject to see who teaches it.</p>
            {user.program_id ? (
              <SubjectSearch
                selected={null}
                programId={user.program_id}
                onSelect={(subject) => {
                  if (subject) navigate('/tutors?subject_id=' + encodeURIComponent(subject.id));
                }}
              />
            ) : (
              <p>Your program is unavailable.</p>
            )}
          </section>
          <div>
            <HomeSessions />
            <section className="tasks">
              <h2>{tutor ? 'Teaching tools' : 'Quick links'}</h2>
              {tutor && (
                <>
                  <TaskLink icon={GraduationCap} to="/tutor" label="Teaching requests" />
                  <TaskLink icon={CalendarPlus} to="/tutor/availability" label="Manage availability" />
                </>
              )}
              <TaskLink icon={BookOpen} to="/tutor-applications" label="View tutor applications" />
              <TaskLink icon={History} to="/sessions?show=COMPLETED" label="Completed sessions and feedback" />
            </section>
          </div>
        </div>
      )}
    </section>
  );
}
