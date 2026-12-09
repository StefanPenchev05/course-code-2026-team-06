import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { hasRole } from '../features/auth/types';
import { Button } from '../shared/ui';
import { RealtimeNotice } from './RealtimeNotice';
import { devPasswordLogin } from '../features/auth/devLogin';
import { SponsorAcknowledgement } from '../features/sponsorReports';

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);
  const teaching = hasRole(user, 'tutor') && (pathname === '/tutor' || pathname.startsWith('/tutor/'));
  const student = user?.verified_student;
  const coordinator = hasRole(user, 'coordinator');

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className={user ? 'app app--signed-in' : 'app app--public'}>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="app-header">
        <div className="app-header__inner">
          <Link to={coordinator ? '/coordinator' : '/'} className="app-header__brand" aria-label="Tutti home">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>Tutti</span>
          </Link>
          <nav aria-label="Main" className="app-header__nav">
            {user ? (
              <>
                {!coordinator && <NavLink to="/" end>Home</NavLink>}
                {student && (
                  <>
                    <NavLink to="/tutors">Find a tutor</NavLink>
                    <NavLink to="/sessions">My sessions</NavLink>
                  </>
                )}
                {hasRole(user, 'tutor') && <NavLink to="/tutor">Teaching</NavLink>}
                {coordinator && <NavLink to="/coordinator">Coordinator</NavLink>}
              </>
            ) : (
              <>
                <NavLink to="/login">Log in</NavLink>
                {import.meta.env.DEV && devPasswordLogin() && <NavLink to="/register">Register</NavLink>}
              </>
            )}
          </nav>
          {user && (
            <div className="app-header__account">
              <span className="app-header__name" title={user.name}>{user.name}</span>
              <Button variant="link" onClick={() => void handleLogout()} loading={loggingOut}>Log out</Button>
            </div>
          )}
        </div>
      </header>
      {teaching && (
        <nav className="section-nav" aria-label="Teaching">
          <div className="section-nav__inner">
            <NavLink to="/tutor" end>Requests</NavLink>
            <NavLink to="/tutor/availability">My availability</NavLink>
            <NavLink to="/tutor/activity">My activity</NavLink>
            {student && <NavLink to="/tutor-applications">Tutor applications</NavLink>}
          </div>
        </nav>
      )}
      <RealtimeNotice />
      <main id="main" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
      {student && (
        <footer className="support-footer">
          <span>Tutti <span aria-hidden="true">/</span> Peer tutoring</span>
          <div>
            <Link to="/tutor-applications">{hasRole(user, 'tutor') ? 'Tutor applications' : 'Become a tutor'}</Link>
            <Link to="/report">Report a problem</Link>
          </div>
        </footer>
      )}
      <SponsorAcknowledgement />
    </div>
  );
}
