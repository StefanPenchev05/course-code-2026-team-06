import { TeachingNavigation } from '../app/WorkspaceNavigation';
import { Link } from 'react-router';
import { TutorQueues } from '../features/bookings/TutorQueues';
import '../styles/teaching.css';

/** Teaching (#33): answer session requests and complete confirmed sessions. */
export function TeachingPage() {
  return (
    <section className="page teaching-page">
      <header className="teaching-page__header">
        <div>
          <h1>Teaching</h1>
          <p>Answer new requests and mark confirmed sessions as completed after they take place.</p>
        </div>
        <Link className="button button--secondary" to="/tutor/availability">Manage availability</Link>
      </header>
      <TeachingNavigation />
      <TutorQueues />
    </section>
  );
}
