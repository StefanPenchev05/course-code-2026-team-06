import { Heading } from '../shared/components/Workspace';
import { VerificationQueue } from '../features/verifications';

/** /coordinator/verifications (#51): student registrations waiting for review, oldest first. */
export function CoordinatorVerificationsPage() {
  return (
    <section className="page records">
      <Heading title="Student registrations">Check enrollment against university records.</Heading>
      <VerificationQueue />
    </section>
  );
}
