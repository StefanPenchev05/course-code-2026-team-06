import { Link, useLocation, useParams } from 'react-router';
import { TutorOverview } from '../features/coordinatorMonitoring';

/** /coordinator/tutors/:id (#35): one tutor's totals, subjects, schedule with policy cancellation, and feedback. */
export function CoordinatorTutorPage() {
  const { search } = useLocation();
  const { id = '' } = useParams();

  return (
    <section className="page record">
      <p className="return">
        <Link to={'/coordinator/tutors' + search}>← All tutors</Link>
      </p>
      <TutorOverview key={id} id={id} />
    </section>
  );
}
