import { Heading } from '../shared/components/Workspace';
import { VerificationQueue } from '../features/verifications';

/** /coordinator/verifications (#51): student registrations waiting for review, oldest first. */
export function CoordinatorVerificationsPage() {
  return (
    <section className="page records">
      <Heading title="Student registrations" category="Faculty">
        New students of your faculty can use Tutti only after you approve their registration. Open one to check it against the
        university’s records.
      </Heading>
      <VerificationQueue />
    </section>
  );
}
