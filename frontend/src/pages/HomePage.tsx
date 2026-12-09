import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { ResubmitForm } from '../features/auth/ResubmitForm';
import { hasRole } from '../features/auth/types';
import { Alert } from '../shared/ui';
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
  if (!user) return null;
  if (hasRole(user, 'coordinator')) return <Navigate to="/coordinator" replace />;

  return (
    <section className="page home">
      <header className="page-heading home__heading">
        <h1>Welcome, {user.name}</h1>
      </header>
      <VerificationNotice />
      {user.verified_student && (
        <div className="home__desk">
          <section className="home-search" aria-labelledby="home-search-heading">
            <h2 id="home-search-heading">Find a tutor</h2>
            <p>Choose a subject to find approved peer tutors and see their free times.</p>
            <SubjectSearch
              selected={null}
              programId={user.program_id}
              onSelect={(subject) => {
                if (subject) navigate(`/tutors?subject_id=${encodeURIComponent(subject.id)}`);
              }}
            />
          </section>
          <div className="home__side">
            <NextSession />
            {hasRole(user, 'tutor') ? (
              <Link className="destination-link" to="/tutor"><strong>Teaching</strong><span>Review requests and confirmed sessions</span></Link>
            ) : (
              <Link className="destination-link" to="/tutor-applications"><strong>Become a tutor</strong><span>Apply to teach a subject</span></Link>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
