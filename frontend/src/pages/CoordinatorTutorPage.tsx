import { Link, useSearchParams, useParams } from 'react-router';
import { TutorOverview } from '../features/coordinatorMonitoring';

/** /coordinator/tutors/:id (#35): one tutor's totals, subjects, schedule with policy cancellation, and feedback. */
export function CoordinatorTutorPage() {
  const [params] = useSearchParams();
  const filters = new URLSearchParams(params);
  filters.delete('view');
  const search = filters.size ? '?' + filters.toString() : '';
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
