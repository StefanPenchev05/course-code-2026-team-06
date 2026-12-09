import { Link, useParams } from 'react-router';
import { TutorOverview } from '../features/coordinatorMonitoring';

/** /coordinator/tutors/:id (#35): one tutor's totals, subjects, schedule with policy cancellation, and feedback. */
export function CoordinatorTutorPage() {
  const { id = '' } = useParams();

  return (
    <section className="page coord-page coord-detail">
      <p className="coord-back">
        <Link to="/coordinator/tutors">← All tutors</Link>
      </p>
      <p><Link className="button button--secondary" to={`/coordinator/tutors/${encodeURIComponent(id)}/calendar`}>Open tutor schedule calendar</Link></p>
      <TutorOverview key={id} id={id} />
    </section>
  );
}
