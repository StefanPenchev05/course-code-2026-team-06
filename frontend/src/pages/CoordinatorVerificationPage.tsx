import { Link, useLocation, useParams } from 'react-router';
import { VerificationReview } from '../features/verifications';

/** /coordinator/verifications/:id (#51): one registration with approve and reject. */
export function CoordinatorVerificationPage() {
  const { search } = useLocation();
  const { id = '' } = useParams();

  return (
    <section className="page coord-page coord-detail">
      <p className="coord-back">
        <Link to={`/coordinator/verifications${search}`}>← All registrations</Link>
      </p>
      <VerificationReview key={id} id={id} />
    </section>
  );
}
