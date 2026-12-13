import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, NavLink } from 'react-router';
import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { hasRole, type CurrentUser } from '../features/auth/types';
import { Appearance } from '../shared/ui/Appearance';

import { Button } from '../shared/ui';

export function Wordmark() {
  return (
    <Link className="brand" to="/" aria-label="Tutti">
      <img src="/tutti.svg" alt="" width="36" height="33" />
      Tutti
    </Link>
  );
}

export function Navigation({ user, busy, onLogout }: { user: CurrentUser; busy: boolean; onLogout: () => void }) {
  const { pathname } = useLocation();
  const coordinator = hasRole(user, 'coordinator');
  const faculty = coordinator && (pathname.startsWith('/coordinator') || !user.verified_student);
  const reviewing = faculty && !/^\/coordinator\/(tutors|participation|sponsor-reports)(\/|$)/.test(pathname);
  const tutor = hasRole(user, 'tutor');
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const account = useRef<HTMLDivElement>(null);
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
        {faculty ? (
          <>
            <Link
              to="/coordinator"
              className={reviewing ? 'active' : undefined}
              aria-current={reviewing ? 'page' : undefined}
            >
              Reviews
            </Link>
            <NavLink to="/coordinator/tutors">Tutors</NavLink>
            <NavLink
              className={({ isActive }) => (isActive || pathname === '/coordinator/sponsor-reports' ? 'active' : '')}
              to="/coordinator/participation"
            >
              Participation
            </NavLink>
          </>
        ) : (
          <>
            {user.verified_student && (
              <>
                <NavLink to="/" end>
                  Home
                </NavLink>
                <NavLink to="/tutors">Find a tutor</NavLink>
                <NavLink to="/sessions">My sessions</NavLink>
              </>
            )}
            {tutor && <NavLink to="/tutor">Teaching</NavLink>}
          </>
        )}
      </div>
      <div className="utilities">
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
            <UserRound aria-hidden size={19} />
            <ChevronDown size={14} aria-hidden />
          </Button>
          <div
            id="account-menu"
            hidden={!expanded}
            className="account-menu"
            onClick={(event) => {
              if ((event.target as Element).closest('a')) setExpanded(false);
            }}
          >
            <strong>{user.name}</strong>
            <p>{faculty ? 'Faculty coordinator' : tutor ? 'Student and tutor' : 'Student'}</p>
            {coordinator && user.verified_student && (
              <Link to={faculty ? '/' : '/coordinator'}>{faculty ? 'Student home' : 'Faculty reviews'}</Link>
            )}
            {user.verified_student && (
              <>
                <Link to="/tutor-applications">{tutor ? 'My applications' : 'Become a tutor'}</Link>
                <Link to="/report">Report a problem</Link>
              </>
            )}
            <div className="preference-row">
              Appearance <Appearance />
            </div>
          </div>
        </div>
        <Button title="Log out" aria-label="Log out" variant="ghost" size="icon" onClick={onLogout} loading={busy}>
          <LogOut size={18} aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
