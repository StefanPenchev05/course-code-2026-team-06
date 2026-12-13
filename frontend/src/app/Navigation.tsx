import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import {
  BadgeCheck,
  CalendarDays,
  CalendarPlus,
  ChartColumn,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  FileChartColumn,
  Flag,
  GraduationCap,
  House,
  Inbox,
  LibraryBig,
  LogOut,
  Search,
  Users,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { hasRole, type CurrentUser } from '../features/auth/types';
import { Appearance } from '../shared/ui/Appearance';
import { Avatar } from '../shared/ui/Avatar';
import { Button } from '../shared/ui';

interface Destination {
  to: string;
  label: string;
  icon: LucideIcon;
}

const learn: Destination[] = [
  { to: '/tutors', label: 'Find a tutor', icon: Search },
  { to: '/sessions', label: 'My sessions', icon: CalendarDays },
];
const teach: Destination[] = [
  { to: '/tutor', label: 'Teaching', icon: GraduationCap },
  { to: '/tutor/availability', label: 'Availability', icon: CalendarPlus },
  { to: '/tutor/activity', label: 'Teaching activity', icon: ChartColumn },
];
const faculty: Destination[] = [
  { to: '/coordinator', label: 'Faculty overview', icon: LibraryBig },
  { to: '/coordinator/tutors', label: 'Tutor directory', icon: Users },
  { to: '/coordinator/verifications', label: 'Student verification', icon: ClipboardCheck },
  { to: '/coordinator/tutor-applications', label: 'Tutor applications', icon: BadgeCheck },
  { to: '/coordinator/no-show-reports', label: 'Attendance reports', icon: CalendarDays },
  { to: '/coordinator/issues', label: 'Issue reports', icon: Inbox },
  { to: '/coordinator/flags', label: 'Flagged users', icon: Flag },
  { to: '/coordinator/sponsor-reports', label: 'Sponsor reports', icon: FileChartColumn },
];

function Destinations({ items }: { items: Destination[] }) {
  return items.map(({ to, label, icon: Icon }) => (
    <NavLink key={to} to={to} end={to === '/tutor' || to === '/coordinator' || to === '/'}>
      <Icon aria-hidden size={18} />
      {label}
    </NavLink>
  ));
}

export function Wordmark() {
  return (
    <Link className="brand" to="/" aria-label="Tutti">
      <img src="/tutti.svg" alt="" width="36" height="33" />
      Tutti
    </Link>
  );
}

export function Navigation({ user, busy, onLogout }: { user: CurrentUser; busy: boolean; onLogout: () => void }) {
  const coordinator = hasRole(user, 'coordinator');
  const tutor = hasRole(user, 'tutor');
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const account = useRef<HTMLDivElement>(null);
  const primary: Destination[] = coordinator
    ? faculty.slice(0, 3)
    : [
        { to: '/', label: 'Overview', icon: House },
        ...(user.verified_student ? learn : []),
        ...(tutor
          ? teach.slice(0, 2)
          : user.verified_student
            ? [{ to: '/tutor-applications', label: 'Become a tutor', icon: GraduationCap }]
            : []),
      ];
  const other = [
    ...(coordinator
      ? [...faculty.slice(3), ...(user.verified_student ? learn : []), ...(tutor ? teach : [])]
      : tutor
        ? teach.slice(2)
        : []),
    ...((tutor || coordinator) && user.verified_student
      ? [{ to: '/tutor-applications', label: 'My applications', icon: BadgeCheck }]
      : []),
    ...(user.verified_student ? [{ to: '/report', label: 'Report a problem', icon: CircleHelp }] : []),
  ];
  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: PointerEvent) {
      if (!account.current?.contains(event.target as Node)) setExpanded(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [expanded]);
  return (
    <nav aria-label="Main" className="navigation">
      <div className="destinations">
        <Destinations items={primary} />
      </div>
      <div className="utilities">
        <Appearance />
        <div
          ref={account}
          className="account"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setExpanded(false);
              trigger.current?.focus();
            }
          }}
        >
          <Button
            title="Account and more"
            ref={trigger}
            variant="ghost"
            aria-label="Account and more"
            aria-expanded={expanded}
            aria-controls="account-menu"
            onClick={() => setExpanded(!expanded)}
          >
            <UserRound size={20} aria-hidden />
            <ChevronDown size={15} aria-hidden />
          </Button>
          <div
            id="account-menu"
            hidden={!expanded}
            className="account-menu"
            onClick={(e) => {
              if ((e.target as Element).closest('a')) setExpanded(false);
            }}
          >
            <Avatar name={user.name} />
            <strong>{user.name}</strong>
            <p>{coordinator ? 'Faculty coordinator' : tutor ? 'Student and tutor' : 'Student'}</p>
            <Destinations items={other} />
          </div>
        </div>
        <Button title="Log out" aria-label="Log out" variant="ghost" size="icon" onClick={onLogout} loading={busy}>
          <LogOut size={18} aria-hidden />
        </Button>
      </div>
      {coordinator && pathname.startsWith('/coordinator') && (
        <div className="context-nav">
          <Destinations items={faculty.slice(3)} />
        </div>
      )}
    </nav>
  );
}
