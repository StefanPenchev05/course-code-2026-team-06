import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Heading } from '../shared/components/Workspace';

const queues = [
  ['verifications', 'Student registrations'],
  ['tutor-applications', 'Tutor applications'],
  ['no-show-reports', 'No-show reports'],
  ['issues', 'Problem reports'],
  ['flags', 'Flagged accounts'],
];

export function CoordinatorHomePage() {
  return (
    <section className="page reading">
      <Heading title="Faculty reviews" />
      <ul className="directory-links">
        {queues.map(([path, label]) => (
          <li key={path}>
            <Link to={'/coordinator/' + path}>
              {label}
              <ChevronRight aria-hidden size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
