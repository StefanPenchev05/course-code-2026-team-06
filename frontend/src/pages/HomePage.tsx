import { ProgramShortcuts } from '../features/catalog';
import { ArrowRight } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { HomeSessions } from '../features/bookings/HomeSessions';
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
  const { user } = useAuth();
  if (!user) return null;
  if (hasRole(user, 'coordinator') && !user.verified_student) return <Navigate to="/coordinator" replace />;
  return (
    <section className="page home">
      <header className="welcome">
        <h1>Welcome, {user.name}</h1>
        {user.verified_student && (
          <Link className="button button--primary" to="/tutors">
            Find a tutor <ArrowRight size={17} aria-hidden />
          </Link>
        )}
      </header>
      <VerificationNotice />
      {user.verified_student && (
        <div className={user.program_id ? 'home-columns' : 'home-single'}>
          <HomeSessions />
          {user.program_id && <ProgramShortcuts id={user.program_id} />}
        </div>
      )}
    </section>
  );
}
