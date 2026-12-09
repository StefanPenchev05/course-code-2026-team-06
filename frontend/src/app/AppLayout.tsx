import { Alert } from '../shared/ui/Alert';
import { Button } from '../shared/ui/Button';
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
  BadgeCheck,
  ClipboardList,
  Flag,
  Inbox,
  Users,
  FileChartColumn,
  LifeBuoy,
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
  const faculty = !!user && hasRole(user, 'coordinator');
  const teaching = !!user && hasRole(user, 'tutor');
  const layout = faculty ? 'faculty-shell' : teaching ? 'teaching-shell' : 'learner-shell';
  const menuButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  async function signOut() {
    setLogoutFailed(false);
    setBusy(true);
    try {
      await logout();
      const providerLogout = import.meta.env.DEV && import.meta.env.VITE_DEMO_LOGOUT_URL;
      if (providerLogout) {
        window.location.replace(providerLogout);
        return;
      }
      navigate('/login', { replace: true });
    } catch {
      setLogoutFailed(true);
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }
  return (
    <div className={'app' + (user ? ' signed-in ' + layout : ' guest-shell')}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="masthead">
        <Link to="/" className="wordmark" aria-label="Tutti">
          <BookOpen aria-hidden="true" size={25} strokeWidth={1.6} />
          Tutti
        </Link>
        <span className="masthead-context">University peer tutoring</span>
        <div className="masthead-actions">
          <Appearance />
          {user && (
            <details className="account-summary">
              <summary aria-label="Account details">
                <UserRound size={19} aria-hidden="true" />
                <span>Account</span>
              </summary>
              <div>
                <strong>{user.name}</strong>
                <span>
                  {hasRole(user, 'coordinator')
                    ? 'Faculty coordinator'
                    : hasRole(user, 'tutor')
                      ? 'Student and tutor'
                      : 'Student'}
                </span>
              </div>
            </details>
          )}
          {user && (
            <Button variant="ghost"
              ref={menuButton}
              size="icon" className="mobile-menu"
              aria-label={open ? 'Close navigation' : 'Open navigation'}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setOpen(false);
              }}
              aria-expanded={open}
              aria-controls="app-navigation"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </Button>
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
          <span className="nav-label">{faculty ? 'Workspace' : 'Learning'}</span>
          <NavLink end to="/">
            <House />
            Overview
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
              <NavLink to="/tutor-applications">
                <BadgeCheck />
                Become a tutor
              </NavLink>
            </>
          )}
          {hasRole(user, 'tutor') && (
            <>
              <span className="nav-label">Teaching workspace</span>
              <NavLink end to="/tutor">
                <GraduationCap />
                Teaching
              </NavLink>
              <NavLink to="/tutor/availability">
                <Compass />
                Availability
              </NavLink>
              <NavLink to="/tutor/activity">
                <ChartNoAxesColumn />
                Teaching activity
              </NavLink>
            </>
          )}
          {hasRole(user, 'coordinator') && (
            <>
              <span className="nav-label">Faculty</span>
              <NavLink end to="/coordinator">
                <LayoutDashboard />
                Faculty overview
              </NavLink>
              <NavLink to="/coordinator/tutors">
                <Users />
                Tutor directory
              </NavLink>
              <span className="nav-label">Review</span>
              <NavLink to="/coordinator/verifications">
                <ClipboardList />
                Student verification
              </NavLink>
              <NavLink to="/coordinator/tutor-applications">
                <BadgeCheck />
                Tutor applications
              </NavLink>
              <NavLink to="/coordinator/no-show-reports">
                <CalendarDays />
                Attendance reports
              </NavLink>
              <NavLink to="/coordinator/issues">
                <Inbox />
                Issue reports
              </NavLink>
              <span className="nav-label">Administration</span>
              <NavLink to="/coordinator/flags">
                <Flag />
                Flagged users
              </NavLink>
              <NavLink to="/coordinator/sponsor-reports">
                <FileChartColumn />
                Sponsor reports
              </NavLink>
            </>
          )}
          {user.verified_student && (
            <NavLink className="help-link" to="/report">
              <LifeBuoy />
              Report a problem
            </NavLink>
          )}
          <Button variant="ghost" className="logout" disabled={busy} onClick={() => void signOut()}>
            <LogOut size={18} />
            Log out
          </Button>
        </nav>
      ) : (
        <nav className="public-nav" aria-label="Main">
          <NavLink to="/login">Log in</NavLink>
          {import.meta.env.DEV && devPasswordLogin() && <NavLink to="/register">Register</NavLink>}
        </nav>
      )}
      <div className={user && hasRole(user, 'coordinator') ? 'workspace faculty-workspace' : 'workspace'}>
        <RealtimeNotice />
        <main className="app-main" id="main" tabIndex={-1}>
          {logoutFailed && <Alert title="Log out failed">Please try Log out again.</Alert>}
          <Outlet />
        </main>
        <SponsorAcknowledgement />
      </div>
    </div>
  );
}
