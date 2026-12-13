import { Heading, TaskLink } from '../shared/components/Workspace';
import { BadgeCheck, BookOpenCheck, ClipboardList, Flag, MessagesSquare, Users, FileChartColumn } from 'lucide-react';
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
    <section className="page faculty">
      <Heading category="Coordination" title="Faculty overview" />
      <section className="metrics" aria-label="Faculty participation">
        <FacultyOverview />
      </section>
      <div className="split">
        {desks.map((desk) => (
          <section className="tasks" key={desk.title}>
            <h2>{desk.title}</h2>
            {desk.links.map((item) => (
              <TaskLink
                key={item.path}
                label={item.title}
                icon={item.icon}
                hint={item.hint}
                to={'/coordinator/' + item.path}
              />
            ))}
          </section>
        ))}
      </div>
    </section>
  );
}
