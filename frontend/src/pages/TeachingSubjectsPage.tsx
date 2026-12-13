import { TeachingNav } from '../shared/components/Workspace';
import { TeachingSubjects } from '../features/tutors/TeachingSubjects';

export function TeachingSubjectsPage() {
  return (
    <section className="page reading">
      <h1>Teaching</h1>
      <TeachingNav />
      <TeachingSubjects />
    </section>
  );
}
