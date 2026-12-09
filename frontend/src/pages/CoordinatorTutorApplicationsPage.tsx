import { useSearchParams } from 'react-router';
import { ApplicationQueue, isApplicationStatus } from '../features/tutorApplications';

export function CoordinatorTutorApplicationsPage() {
  const [params] = useSearchParams();
  const status = params.get('status') ?? '';
  const shown = isApplicationStatus(status) ? status : 'PENDING';
  return <section className="page application-queue" aria-label="Tutor applications">
    <ApplicationQueue key={shown} status={shown} />
  </section>;
}
