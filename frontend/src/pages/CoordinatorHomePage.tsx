import { Link } from 'react-router';
import {
  ArrowUpRight,
  BadgeCheck,
  BookOpenCheck,
  ClipboardList,
  Flag,
  MessagesSquare,
  Users,
  FileChartColumn,
} from 'lucide-react';
import { FacultyOverview } from '../features/coordinatorMonitoring';

const desks = [
  {
    title: 'Review queue',
    links: [
      {
        path: 'verifications',
        title: 'Student registrations',
        hint: 'Check enrollment and program membership.',
        icon: Users,
      },
      {
        path: 'tutor-applications',
        title: 'Tutor applications',
        hint: 'Review declared grades and subject qualifications.',
        icon: BadgeCheck,
      },
      {
        path: 'no-show-reports',
        title: 'No-show reports',
        hint: 'Review attendance evidence from participants.',
        icon: ClipboardList,
      },
    ],
  },
  {
    title: 'Faculty operations',
    links: [
      {
        path: 'issues',
        title: 'Problem reports',
        hint: 'Investigate and resolve reported problems.',
        icon: MessagesSquare,
      },
      { path: 'flags', title: 'Flagged accounts', hint: 'Review repeat violations and account status.', icon: Flag },
      {
        path: 'tutors',
        title: 'Tutors',
        hint: 'Inspect teaching activity, schedules and feedback.',
        icon: BookOpenCheck,
      },
      {
        path: 'sponsor-reports',
        title: 'Sponsor reports',
        hint: 'Export anonymous semester summaries.',
        icon: FileChartColumn,
      },
    ],
  },
];

export function CoordinatorHomePage() {
  return (
    <section className="page">
      <h1>Coordinator</h1>
      <p>Tutoring in your faculty at a glance.</p>
      <FacultyOverview />
      <div className="faculty-desks">
        {desks.map((desk) => (
          <section key={desk.title}>
            <h2>{desk.title}</h2>
            <ul className="desk-links">
              {desk.links.map((item) => (
                <li key={item.path}>
                  <item.icon aria-hidden="true" />
                  <div>
                    <Link to={'/coordinator/' + item.path}>{item.title}</Link>
                    <p>{item.hint}</p>
                  </div>
                  <ArrowUpRight aria-hidden="true" />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
