import { Link } from 'react-router';
import { TutorQueues } from '../features/bookings/TutorQueues';

/** Teaching (#33): answer session requests and complete confirmed sessions. */
export function TeachingPage() {
  return (
    <section className="page">
      <header className="overview-heading">
        <h1>Teaching</h1>
        <Link className="button button--secondary" to="/tutor/availability">
          Manage availability
        </Link>
      </header>
      <p className="teaching-links">
        <Link to="/tutor/activity">View teaching activity</Link>
      </p>
      <TutorQueues />
    </section>
  );
}
