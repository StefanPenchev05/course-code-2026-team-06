import { Link, useLocation, useParams } from 'react-router';
import { ApplicationReview } from '../features/tutorApplications';

/** /coordinator/tutor-applications/:id: one application with the private grade, approve and reject (#30). */
export function CoordinatorTutorApplicationPage() {
  const { search } = useLocation();
  const { id = '' } = useParams();

  return (
    <section className="page coord-page coord-detail">
      <p className="coord-back">
        <Link to={`/coordinator/tutor-applications${search}`}>← All tutor applications</Link>
      </p>
      <ApplicationReview key={id} id={id} />
    </section>
  );
}
