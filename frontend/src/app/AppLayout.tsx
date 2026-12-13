import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Alert } from '../shared/ui';
import { Navigation, Wordmark } from './Navigation';
import { useAuth } from '../features/auth/AuthContext';
import { devPasswordLogin } from '../features/auth/devLogin';
import { SponsorAcknowledgement } from '../features/sponsorReports';
import { Appearance } from '../shared/ui/Appearance';
import { RealtimeNotice } from './RealtimeNotice';

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (previous.current !== pathname) {
      previous.current = pathname;
      main.current?.focus({ preventScroll: true });
      main.current?.scrollIntoView?.({ block: 'start' });
    }
  }, [pathname]);
  const [busy, setBusy] = useState(false);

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
    }
  }
  return (
    <div className={user ? 'workspace' : 'public-site'}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="toolbar">
        <div className="toolbar-inner">
          <Wordmark />
          {user ? (
            <Navigation key={user.id} user={user} busy={busy} onLogout={() => void signOut()} />
          ) : (
            <nav aria-label="Main" className="guest-nav">
              {import.meta.env.DEV &&
                devPasswordLogin() &&
                (pathname === '/register' ? <Link to="/login">Log in</Link> : <Link to="/register">Register</Link>)}
              <Appearance />
            </nav>
          )}
        </div>
      </header>
      <RealtimeNotice />
      <main id="main" ref={main} tabIndex={-1}>
        {logoutFailed && <Alert title="Log out failed">Please try Log out again.</Alert>}
        <Outlet />
      </main>
      <SponsorAcknowledgement />
    </div>
  );
}
