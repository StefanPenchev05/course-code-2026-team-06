import { Link, useLocation, useParams } from 'react-router';
import { IssueReview } from '../features/issueInbox';

/** /coordinator/issues/:id (#53): one problem report with its resolution. */
export function CoordinatorIssuePage() {
  const { search } = useLocation();
  const { id = '' } = useParams();

  return (
    <section className="page coord-page coord-detail">
      <p className="coord-back">
        <Link to={`/coordinator/issues${search}`}>← All problem reports</Link>
      </p>
      <IssueReview key={id} id={id} />
    </section>
  );
}
