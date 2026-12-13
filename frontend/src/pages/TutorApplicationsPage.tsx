import { Heading } from '../shared/components/Workspace';
import { StudentApplications } from '../features/tutorApplications';
import { usePolicy } from '../shared/policy';

/** /tutor-applications: verified students apply to tutor a subject and follow the decisions (#30). */
export function TutorApplicationsPage() {
  const range = usePolicy().policy?.tutoring;
  return (
    <section className="page reading applications">
      <Heading title="Tutor applications">
        Apply for one subject at a time.{range && ` Minimum grade ${range.min_grade}/${range.max_grade}.`}
      </Heading>
      <StudentApplications />
    </section>
  );
}
