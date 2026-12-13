import { Link } from 'react-router';
import { Heading } from '../shared/components/Workspace';
import { FacultyOverview } from '../features/coordinatorMonitoring';

export function CoordinatorParticipationPage() {
  return (
    <section className="page participation">
      <Heading title="Faculty overview" action={<Link to="/coordinator/sponsor-reports">Sponsor reports</Link>} />
      <section className="metrics" aria-label="Faculty participation">
        <FacultyOverview />
      </section>
    </section>
  );
}
