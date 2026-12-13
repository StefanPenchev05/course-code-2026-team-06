import { TeachingNav } from '../shared/components/Workspace';
import { TutorQueues } from '../features/bookings/TutorQueues';

export function TeachingPage() {
  return (
    <section className="page teaching">
      <h1>Teaching</h1>
      <TeachingNav />
      <TutorQueues />
    </section>
  );
}
