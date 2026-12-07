import { HomeSessions } from '../features/bookings/HomeSessions';
import { SubjectSearch } from '../features/catalog';
import { Link, useNavigate } from 'react-router';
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

  return (
    <section className="page">
      <header className="workspace-banner"><img src="/study.webp" alt="" />
        <h1>Welcome, {user.name}</h1>
        {user.verified_student ? <><p>Explore subjects in your program and choose a time to study with a peer.</p><Link to="/tutors">Explore tutors <span aria-hidden="true">→</span></Link></> :
          <p>{hasRole(user,'coordinator') ? 'Review faculty requests, tutoring activity and student registrations.' : 'Your registration and account status appear below.'}</p>}
      </header>
      <VerificationNotice />
      {user.verified_student && <div className="home-columns"><section className="home-subjects"><h2>Subjects in your program</h2>{user.program_id ? <SubjectSearch selected={null} programId={user.program_id} onSelect={subject=>{if(subject) navigate('/tutors?subject_id='+encodeURIComponent(subject.id));}}/> : <p>Your program is unavailable.</p>}</section><HomeSessions/></div>}
      <ul className="action-grid">
        {user.verified_student && (
          <>
            <li>
              <Link to="/tutors">Find a tutor</Link><p>Search approved tutors by subject.</p>
            </li>
            <li>
              <Link to="/sessions">My sessions</Link><p>Review requests and confirmations.</p><Link to="/sessions?show=COMPLETED">Completed sessions and feedback</Link>
            </li>
            <li>
              <Link to="/tutor-applications">Become a tutor</Link><p>View your application status or apply to teach.</p>
            </li>
            <li>
              <Link to="/report">Report a problem</Link><p>Send a private report to your coordinator.</p>
            </li>
          </>
        )}
        {hasRole(user, 'tutor') && (
          <>
            <li>
              <Link to="/tutor">Teaching</Link>
            </li>
            <li>
              <Link to="/tutor/availability">My availability</Link>
            </li>
            <li>
              <Link to="/tutor/activity">My activity</Link>
            </li>
          </>
        )}
        {hasRole(user, 'coordinator') && (
          <li>
            <Link to="/coordinator/tutor-applications">Review tutor applications</Link>
          </li>
        )}
        {hasRole(user, 'coordinator') && (
          <li>
            <Link to="/coordinator">Coordinator tools</Link>
          </li>
        )}
      </ul>
    </section>
  );
}
