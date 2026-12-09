import { useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { hasRole } from '../features/auth/types';
import { Button, Icon, Initials } from '../shared/ui';
import { useMediaQuery } from '../shared/hooks/useMediaQuery';
import { RealtimeNotice } from './RealtimeNotice';
import { devPasswordLogin } from '../features/auth/devLogin';
import { SponsorAcknowledgement } from '../features/sponsorReports';
import { CoordinatorNavigation } from '../pages/CoordinatorWorkspace';

function CourseFinder() {
  const navigate = useNavigate();
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    navigate(query ? '/tutors?' + new URLSearchParams({ q: query }) : '/tutors');
  }
  return (
    <form className="utility-search" role="search" aria-label="Course finder" onSubmit={search}>
      <button type="submit" aria-label="Search courses"><Icon name="search" /></button>
      <input type="search" name="q" maxLength={100} aria-label="Course name or code" placeholder="Search courses by name or code" />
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
      <span className="app-header__name">{user.name}</span>
      <Button variant="link" onClick={() => void handleLogout()} loading={loggingOut}><Icon name="signOut" />Log out</Button>
    </div>
  );

  return (
    <div className={user ? 'app app--signed-in' : 'app app--public'}>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="app-header">
        <div className="brand-row">
          <Link to={coordinator ? '/coordinator' : '/'} className="app-header__brand" aria-label="Tutti home">
            <Icon name="academy" />
            <span>Tutti<small>Peer tutoring</small></span>
          </Link>
          {!sideRail && account}
        </div>
        <nav aria-label="Main" className="app-header__nav">
          {user ? (
            <>
              {!coordinator && <NavLink to="/" end><Icon name="home" />Home</NavLink>}
              {student && <>
                <NavLink to="/tutors"><Icon name="search" />Find a tutor</NavLink>
                <Link to="/calendar" className={schedule ? 'active' : undefined} aria-current={schedule ? 'location' : undefined}><Icon name="calendar" />My schedule</Link>
              </>}
              {tutor && <NavLink to="/tutor"><Icon name="academy" />Teaching</NavLink>}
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
      </header>
      <div className="workspace">
        {user && sideRail && (
          <div className="utility-bar">
            {student ? <CourseFinder key={pathname} /> : <span className="workspace-label">{coordinator ? 'Faculty workspace' : 'Student workspace'}</span>}
            {account}
          </div>
        )}
        {inFaculty && !fullRail && <CoordinatorNavigation />}
        {student && schedule && (
          <nav className="section-nav" aria-label="My schedule">
            <NavLink to="/calendar"><Icon name="calendar" />Calendar</NavLink>
            <NavLink to="/sessions"><Icon name="list" />Sessions</NavLink>
          </nav>
        )}
        {teaching && (
          <nav className="section-nav" aria-label="Teaching">
            <NavLink to="/tutor" end><Icon name="list" />Requests</NavLink>
            <NavLink to="/tutor/availability"><Icon name="clock" />My availability</NavLink>
            <NavLink to="/tutor/activity"><Icon name="chart" />My activity</NavLink>
          </nav>
        )}
        <RealtimeNotice />
        <main id="main" className="app-main" tabIndex={-1}><Outlet /></main>
        {!sideRail && resources}
        <SponsorAcknowledgement />
      </div>
    </div>
  );
}
