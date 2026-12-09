import { Link, useLocation, useParams } from 'react-router';
import { NoShowReview } from '../features/noShowReports';

/** /coordinator/no-show-reports/:id (#54): one no-show allegation with the decision. */
export function CoordinatorNoShowReportPage() {
  const { search } = useLocation();
  const { id = '' } = useParams();

  return (
    <section className="page coord-page coord-detail">
      <p className="coord-back">
        <Link to={`/coordinator/no-show-reports${search}`}>← All no-show reports</Link>
      </p>
      <NoShowReview key={id} id={id} />
    </section>
  );
}
