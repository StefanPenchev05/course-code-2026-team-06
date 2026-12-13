import { Heading } from '../shared/components/Workspace';
import { VerificationQueue } from '../features/verifications';

export function CoordinatorHomePage() {
  return (
    <section className="page records">
      <Heading title="Faculty reviews">Student registrations awaiting verification</Heading>
      <VerificationQueue compact />
    </section>
  );
}
