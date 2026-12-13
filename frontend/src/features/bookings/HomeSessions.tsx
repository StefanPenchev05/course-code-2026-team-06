import { PURPOSE_LABEL } from './rules';
import { MODE_LABEL } from '../../shared/utils/datetime';
import { CalendarDays } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { sessionsApi } from './api';
import type { Session } from './types';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, Spinner } from '../../shared/ui';

async function upcoming(status: 'ACCEPTED' | 'REQUESTED', signal: AbortSignal) {
  const now = Date.now();
  const found: Session[] = [];
  let offset = 0;
  while (found.length < 3) {
    const page = await sessionsApi.mine(status, offset, signal);
    found.push(...page.data.filter((session) => Date.parse(session.ends_at) > now));
    if (!page.pagination.has_more || page.data.length === 0) break;
    offset += page.data.length;
  }
  return found.slice(0, 3);
}

export function HomeSessions() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useLiveRefresh(['booking.changed'], refresh);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([upcoming('ACCEPTED', controller.signal), upcoming('REQUESTED', controller.signal)]).then(
      (pages) => {
        if (!controller.signal.aborted) {
          setSessions(
            pages
              .flat()
              .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
              .slice(0, 3),
          );
          setError(false);
        }
      },
      () => {
        if (!controller.signal.aborted) setError(true);
      },
    );
    return () => controller.abort();
  }, [revision]);
  return (
    <section className="home-sessions panel">
      <header className="row">
        <h2>Upcoming sessions</h2>
        <Link to="/sessions">View all</Link>
      </header>
      {error ? (
        <Alert
          action={
            <Button variant="secondary" onClick={refresh}>
              Retry
            </Button>
          }
        >
          Could not load your sessions.
        </Alert>
      ) : sessions === null ? (
        <Spinner label="Loading sessions…" />
      ) : sessions.length ? (
        <ul>
          {sessions.map((s) => (
            <li key={s.id}>
              <span aria-hidden className="date-stamp">
                <small>{new Date(s.starts_at).toLocaleString(undefined, { month: 'short' })}</small>
                {new Date(s.starts_at).getDate()}
              </span>
              <Link to={s.viewer_role === 'TUTOR' && s.status === 'REQUESTED' ? '/tutor' : '/sessions'}>
                {s.subject_name}
              </Link>
              <time dateTime={s.starts_at}>
                {new Date(s.starts_at).toLocaleString(undefined, {
                  weekday: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
                {' · '}
                {s.duration_minutes} min · {MODE_LABEL[s.mode]}
                <span className="sr-only"> {new Date(s.starts_at).toLocaleDateString()}</span>
              </time>
              <p className="session-context">
                {PURPOSE_LABEL[s.purpose]} · {s.viewer_role === 'TUTOR' ? 'Teaching' : 'Learning'}
              </p>
              <span className={'badge badge--' + s.status.toLowerCase()}>
                {s.status === 'ACCEPTED'
                  ? 'Confirmed'
                  : s.viewer_role === 'TUTOR'
                    ? 'Awaiting your response'
                    : 'Waiting for tutor'}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-agenda">
          <CalendarDays size={28} aria-hidden />
          <strong>No upcoming sessions.</strong>
          <p>Choose a subject to find a tutor and request a session.</p>
        </div>
      )}
    </section>
  );
}
