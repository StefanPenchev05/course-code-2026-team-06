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
      <header className="overview-heading">
        <h1>Welcome, {user.name}</h1>
        {user.verified_student && (
          <Link className="button button--primary" to="/tutors">
            Find a tutor <span aria-hidden="true">→</span>
          </Link>
        )}
      </header>
      <VerificationNotice />
      {user.verified_student && (
        <>
          <div className="home-columns">
            <HomeSessions />
            <section className="home-subjects">
              <h2>Subjects in your program</h2>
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
          </div>
          <div className="overview-links">
            <Link to="/sessions?show=COMPLETED">Completed sessions and feedback</Link>
            <Link to="/tutor-applications">View tutor applications</Link>
          </div>
        </>
      )}
      {hasRole(user, 'tutor') && (
        <p>
          <Link to="/tutor">Open teaching workspace →</Link>
        </p>
      )}
      {hasRole(user, 'coordinator') && (
        <section>
          <h2>Faculty operations</h2>
          <p>
            <Link className="button button--primary" to="/coordinator">
              Coordinator tools
            </Link>
          </p>
          <Link to="/coordinator/tutor-applications">Review tutor applications</Link>
        </section>
      )}
    </section>
  );
}
