import { Link, useLocation, useParams } from 'react-router';
import { Icon } from '../shared/ui';
import { ApplicationReview } from '../features/tutorApplications';

/** /coordinator/tutor-applications/:id: one application with the private grade, approve and reject (#30). */
export function CoordinatorTutorApplicationPage() {
  const { search } = useLocation();
  const { id = '' } = useParams();

  return (
    <section className="page application-record">
      <header className="application-record__head">
        <h2 tabIndex={-1}><Icon name="people" /> Tutor application</h2>
        <Link to={`/coordinator/tutor-applications${search}`} aria-label="All tutor applications" title="All tutor applications"><span aria-hidden="true">×</span></Link>
      </header>
      <ApplicationReview key={id} id={id} />
    </section>
  );
}
