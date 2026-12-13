import { Heading } from '../shared/components/Workspace';
import { TutorDirectory } from '../features/coordinatorMonitoring';

/** /coordinator/tutors (#35): approved tutors of the coordinator's faculty, filtered in the URL. */
export function CoordinatorTutorsPage() {
  return (
    <section className="page records">
      <Heading title="Tutors">Browse approved tutors in your faculty.</Heading>
      <TutorDirectory />
    </section>
  );
}
