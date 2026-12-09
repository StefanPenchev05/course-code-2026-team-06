import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { hasRole } from '../features/auth/types';
import { Button, Icon, Initials } from '../shared/ui';
import { useMediaQuery } from '../shared/hooks/useMediaQuery';
import { RealtimeNotice } from './RealtimeNotice';
import { devPasswordLogin } from '../features/auth/devLogin';
import { SponsorAcknowledgement } from '../features/sponsorReports';
import { coordinatorSections } from '../pages/coordinatorNavigation';
import { CoordinatorNavigation } from '../pages/CoordinatorWorkspace';

function WorkspaceFinder({ student, tutor, coordinator }: { student: boolean; tutor: boolean; coordinator: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [unmatched, setUnmatched] = useState(false);
  const destinations = [
    { name: 'Home', to: '/' },
    ...(student ? [{ name: 'Find a tutor', to: '/tutors' }, { name: 'Calendar', to: '/calendar' }, { name: 'My sessions', to: '/sessions' }] : []),
    ...(tutor ? [{ name: 'Teaching', to: '/tutor' }, { name: 'My availability', to: '/tutor/availability' }, { name: 'My activity', to: '/tutor/activity' }] : []),
    ...(coordinator ? coordinatorSections.flatMap((section) => section.links.map((link) => ({ name: link.label, to: link.to }))) : []),
  ];
  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  const navigate = useNavigate();
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    const page = destinations.find((item) => item.name.toLowerCase() === query.toLowerCase());
    if (page) navigate(page.to);
    else if (student) navigate(query ? '/tutors?' + new URLSearchParams({ q: query }) : '/tutors');
    else setUnmatched(true);
  }
  return (
    <form className="utility-search" role="search" aria-label="Search workspace" onSubmit={search}>
      <button type="submit" aria-label="Search"><Icon name="search" /></button>
      <input ref={input} type="search" name="q" list="workspace-pages" maxLength={100}
        onChange={() => setUnmatched(false)} aria-label={student ? 'Search courses or pages' : 'Find a workspace page'}
        placeholder={student ? 'Search for a course or page…' : 'Search for a workspace page…'} />
      <datalist id="workspace-pages">{destinations.map((item) => <option key={item.to} value={item.name} />)}</datalist>
      <kbd aria-hidden="true">{/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd>
      {unmatched && <span className="finder-message" role="status">Choose a page from the suggestions.</span>}
    </form>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);
  const tutor = hasRole(user, 'tutor');
  const teaching = tutor && (pathname === '/tutor' || pathname.startsWith('/tutor/'));
  const schedule = pathname === '/calendar' || pathname === '/sessions';
  const sideRail = useMediaQuery('(min-width: 48rem)');
  const fullRail = useMediaQuery('(min-width: 68rem)');
  const student = user?.verified_student;
  const coordinator = hasRole(user, 'coordinator');
  const inFaculty = coordinator && (pathname === '/coordinator' || pathname.startsWith('/coordinator/'));

  const resources = student && (
    <nav className="support-nav" aria-label="Student resources">
      {(pathname !== '/' || tutor) && (
        <NavLink to="/tutor-applications"><Icon name="report" />{tutor ? 'Tutor applications' : 'Become a tutor'}</NavLink>
      )}
      <NavLink to="/report"><Icon name="help" />Report a problem</NavLink>
    </nav>
  );

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }

  const account = user && (
    <div className="app-header__account">
      <Initials name={user.name} />
      <span className="app-header__name">{user.name}<small>{coordinator ? 'Coordinator' : tutor ? 'Student tutor' : 'Student'}</small></span>
      <Button variant="link" onClick={() => void handleLogout()} loading={loggingOut} aria-label="Log out" title="Log out"><Icon name="signOut" /><span>Log out</span></Button>
    </div>
  );

  return (
    <div className={user ? 'app app--signed-in' : 'app app--public'}>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="app-header">
        <div className="brand-row">
          <Link to={coordinator ? '/coordinator' : '/'} className="app-header__brand" title="Home">
            <Icon name="academy" />
            <span>Peer Tutoring <br />Platform</span>
          </Link>
          {!sideRail && account}
        </div>
        <nav aria-label="Main" className="app-header__nav">
          {user ? (
            <>
              <NavLink to="/" end><Icon name="home" />Home</NavLink>
              {student && <>
                <NavLink to="/tutors"><Icon name="people" />Find a tutor</NavLink>
                <Link to="/calendar" className={schedule ? 'active' : undefined} aria-current={schedule ? 'location' : undefined}><Icon name="calendar" />My schedule</Link>
                {fullRail && schedule && <div className="rail-children"><NavLink to="/calendar">Calendar view</NavLink><NavLink to="/sessions">My sessions</NavLink></div>}
              </>}
              {tutor && <NavLink to="/tutor"><Icon name="academy" />Teaching</NavLink>}
              {fullRail && teaching && <div className="rail-children"><NavLink to="/tutor" end>Teaching requests</NavLink><NavLink to="/tutor/availability">Availability</NavLink><NavLink to="/tutor/activity">Activity</NavLink></div>}
              {coordinator && <NavLink to="/coordinator"><Icon name="people" />Coordinator</NavLink>}
            </>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              {import.meta.env.DEV && devPasswordLogin() && <NavLink to="/register">Register</NavLink>}
            </>
          )}
        </nav>
        {inFaculty && fullRail && <CoordinatorNavigation />}
        {sideRail && resources}
        {sideRail && account}
      </header>
      <div className="workspace">
        {user && sideRail && (
          <div className="utility-bar">
            <WorkspaceFinder key={pathname} student={Boolean(student)} tutor={tutor} coordinator={coordinator} />
            <time className="utility-date" dateTime={new Date().toLocaleDateString('en-CA')}><Icon name="calendar" />{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())}</time>
          </div>
        )}
        {inFaculty && !fullRail && <CoordinatorNavigation />}
        <RealtimeNotice />
        <main id="main" className="app-main" tabIndex={-1}><Outlet /></main>
        {!sideRail && resources}
        <SponsorAcknowledgement />
      </div>
    </div>
  );
}
