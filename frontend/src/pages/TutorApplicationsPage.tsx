import { Heading } from '../shared/components/Workspace';
import { StudentApplications } from '../features/tutorApplications';
import { usePolicy } from '../shared/policy';

/** /tutor-applications: verified students apply to tutor a subject and follow the decisions (#30). */
export function TutorApplicationsPage() {
  const range = usePolicy().policy?.tutoring;
  return (
    <section className="page applications">
      <Heading category="Teaching" title="Become a tutor">
        Apply to tutor one subject at a time. You need a good grade
        {range ? ` (at least ${range.min_grade}/${range.max_grade})` : ''} in that subject. The coordinator of your
        faculty reviews each application, and you get an email with the decision.
      </Heading>
      <StudentApplications />
    </section>
  );
}
