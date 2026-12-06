import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { hasRole } from '../features/auth/types';
import { Button } from '../shared/ui';
import { RealtimeNotice } from './RealtimeNotice';
import { devPasswordLogin } from '../features/auth/devLogin';
import { SponsorAcknowledgement } from '../features/sponsorReports';

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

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
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="app-header">
        <Link to="/" className="app-header__brand">
          Tutti
        </Link>
        <nav aria-label="Main" className="app-header__nav">
          {user ? (
            <>
              <NavLink to="/" end>
                Home
              </NavLink>
              {user.verified_student && (
                <>
                  <NavLink to="/tutors">Find a tutor</NavLink>
                  <NavLink to="/sessions">My sessions</NavLink>
                </>
              )}
              {hasRole(user, 'tutor') && (
                <>
                  <NavLink to="/tutor" end>
                    Teaching
                  </NavLink>
                  <NavLink to="/tutor/availability">My availability</NavLink>
                  <NavLink to="/tutor/activity">My activity</NavLink>
                </>
              )}
              {hasRole(user, 'coordinator') && <NavLink to="/coordinator">Coordinator</NavLink>}
              <Button variant="link" onClick={() => void handleLogout()} loading={loggingOut}>
                Log out
              </Button>
            </>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              {/* Test accounts only; release builds have university sign-in and nothing to register (#68). */}
              {import.meta.env.DEV && devPasswordLogin() && <NavLink to="/register">Register</NavLink>}
            </>
          )}
        </nav>
      </header>
      <RealtimeNotice />
      <main id="main" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
      <SponsorAcknowledgement />
    </div>
  );
}
