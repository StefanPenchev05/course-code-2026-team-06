import { Link, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { ResubmitForm } from '../features/auth/ResubmitForm';
import { hasRole } from '../features/auth/types';
import { Alert, Icon } from '../shared/ui';
import { SubjectSearch } from '../features/catalog';
import { NextSession } from '../features/bookings/NextSession';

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
  const { user } = useAuth();
  const navigate = useNavigate();
  if (!user || hasRole(user, 'coordinator')) return null;

  return (
    <section className="page home">
      <header className="page-heading home__heading">
        <h1>Welcome, {user.name}</h1>
        {user.verified_student && <p>Find course support and keep track of your tutoring sessions.</p>}
      </header>
      <VerificationNotice />
      {user.verified_student && (
        <div className="home__desk">
          <section className="home-search" aria-labelledby="home-search-heading">
            <h2 id="home-search-heading">Which course do you need help with?</h2>
            <SubjectSearch
              workspace
              selected={null}
              programId={user.program_id}
              onSelect={(subject, query) => {
                if (subject) navigate('/tutors?' + new URLSearchParams({ subject_id: subject.id, ...(query ? { q: query } : {}) }), { state: { focusResults: true } });
              }}
            />
          </section>
          <div className="home__side">
            <NextSession />
            <section className="home-actions" aria-label="Quick actions">
              <h2><Icon name="lightning" />Quick actions</h2>
              <Link className="destination-link" to="/calendar"><Icon name="calendar" /><span><strong>Open calendar</strong><small>View your schedule by date</small></span></Link>
              {hasRole(user, 'tutor') ? (
                <Link className="destination-link" to="/tutor/availability"><Icon name="clock" /><span><strong>Manage availability</strong><small>Edit your published free times</small></span></Link>
              ) : (
                <Link className="destination-link" to="/tutor-applications"><Icon name="academy" /><span><strong>Become a tutor</strong><small>Apply to teach a subject</small></span></Link>
              )}
            </section>
          </div>
        </div>
      )}
    </section>
  );
}
