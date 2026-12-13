import { TutorQueues } from '../features/bookings/TutorQueues';

export function TeachingPage() {
  return (
    <section className="page teaching">
      <h1>Teaching sessions</h1>
      <TutorQueues />
    </section>
  );
}
