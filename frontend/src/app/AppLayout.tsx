import { useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import {
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  Compass,
  GraduationCap,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { hasRole } from '../features/auth/types';
import { devPasswordLogin } from '../features/auth/devLogin';
import { SponsorAcknowledgement } from '../features/sponsorReports';
import { Appearance } from '../shared/ui/Appearance';
import { RealtimeNotice } from './RealtimeNotice';

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  async function signOut() {
    setBusy(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }
  return (
    <div className={'app' + (user ? ' signed-in' : '')}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="masthead">
        <Link to="/" className="wordmark" aria-label="Tutti">
          <BookOpen aria-hidden="true" size={27} />
          Tutti
        </Link>
        <span className="masthead-context">University peer tutoring</span>
        <div className="masthead-actions">
          <Appearance />
          {user && <details className="account-summary">
            <summary aria-label="Account details"><UserRound size={19} aria-hidden="true" /><span>Account</span></summary>
            <div><strong>{user.name}</strong><span>{hasRole(user,'coordinator') ? 'Faculty coordinator' : hasRole(user,'tutor') ? 'Student and tutor' : 'Student'}</span></div>
          </details>}
          {user && (
            <button
              ref={menuButton}
              className="mobile-menu"
              aria-label={open ? 'Close navigation' : 'Open navigation'}
              aria-expanded={open}
              aria-controls="app-navigation"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          )}
        </div>
      </header>
      {user ? (
        <nav
          className={'side-nav' + (open ? ' opened' : '')}
          onKeyDown={(event) => {
            if (open && event.key === 'Escape') {
              setOpen(false);
              menuButton.current?.focus();
            }
          }}
          id="app-navigation"
          aria-label="Main"
          onClick={(event) => {
            if ((event.target as Element).closest('a')) setOpen(false);
          }}
        >
          <span className="nav-label">Workspace</span>
          <NavLink end to="/">
            <House />
            Home
          </NavLink>
          {user.verified_student && (
            <>
              <NavLink to="/tutors">
                <Search />
                Find a tutor
              </NavLink>
              <NavLink to="/sessions">
                <CalendarDays />
                My sessions
              </NavLink>
            </>
          )}
          {hasRole(user, 'tutor') && (
            <>
              <span className="nav-label">Tutor studio</span>
              <NavLink end to="/tutor">
                <GraduationCap />
                Teaching
              </NavLink>
              <NavLink to="/tutor/availability">
                <Compass />
                My availability
              </NavLink>
              <NavLink to="/tutor/activity">
                <ChartNoAxesColumn />
                My activity
              </NavLink>
            </>
          )}
          {hasRole(user, 'coordinator') && (
            <>
              <span className="nav-label">Faculty</span>
              <NavLink to="/coordinator">
                <LayoutDashboard />
                Coordinator
              </NavLink>
            </>
          )}
          <button className="logout" disabled={busy} onClick={() => void signOut()}>
            <LogOut size={18} />
            Log out
          </button>
        </nav>
      ) : (
        <nav className="public-nav" aria-label="Main">
          <NavLink to="/login">Log in</NavLink>
          {import.meta.env.DEV && devPasswordLogin() && <NavLink to="/register">Register</NavLink>}
        </nav>
      )}
      <div className={user && hasRole(user,'coordinator') ? 'workspace faculty-workspace' : 'workspace'}>
        <RealtimeNotice />
        <main className="app-main" id="main" tabIndex={-1}>
          <Outlet />
        </main>
        <SponsorAcknowledgement />
      </div>
    </div>
  );
}
