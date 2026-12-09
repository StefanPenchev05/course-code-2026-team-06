import { useParams } from 'react-router';
import { VerificationQueue } from '../features/verifications';

/** /coordinator/verifications (#51): student registrations waiting for review, oldest first. */
export function CoordinatorVerificationsPage() {
  const Heading = useParams().id ? 'h2' : 'h1';
  return (
    <section className="page coord-page">
      <header className="coord-page-heading">
        <Heading>Student registrations</Heading>
        <p>
          New students of your faculty can use Tutti only after you approve their registration. Open one to check it against the
          university’s records.
        </p>
      </header>
      <VerificationQueue />
    </section>
  );
}
