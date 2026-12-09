import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useLiveRefresh } from '../../shared/realtime';
import { DateMarker, Spinner } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { sessionsApi } from './api';
import { statusLabel } from './rules';
import type { Session } from './types';

export function NextSession() {
  const [load, setLoad] = useState<{ session: Session | null } | 'error' | null>(null);
  const [revision, setRevision] = useState(0);
  const timeZone = browserTimeZone();
  useLiveRefresh(['booking.changed'], () => setRevision((value) => value + 1));

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      sessionsApi.mine('ACCEPTED', 0, controller.signal),
      sessionsApi.mine('REQUESTED', 0, controller.signal),
    ]).then(
      ([accepted, requested]) => {
        if (controller.signal.aborted) return;
        const now = Date.now();
        const next = [...accepted.data, ...requested.data]
          .filter((session) => Date.parse(session.starts_at) >= now)
          .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
        setLoad({ session: next ?? null });
      },
      () => {
        if (!controller.signal.aborted) setLoad('error');
      },
    );
    return () => controller.abort();
  }, [revision]);

  const session = load && load !== 'error' ? load.session : null;

  return (
    <section className="home-agenda" aria-labelledby="home-agenda-heading">
      <h2 id="home-agenda-heading">Next on your schedule</h2>
      {!load && <Spinner label="Checking your schedule…" />}
      {load === 'error' && <p className="muted">Your schedule could not load here.</p>}
      {load && load !== 'error' && !session && <p className="muted">You have no upcoming sessions or requests.</p>}
      {session && (
        <div className="agenda-item home-agenda__session">
          <DateMarker dateTime={session.starts_at} timeZone={timeZone} />
          <div>
            <span className={`badge badge--${session.status.toLowerCase()}`}>{statusLabel(session)}</span>
            <h3>{session.subject_name}</h3>
            <p>{timeRange(session, timeZone)} · {MODE_LABEL[session.mode]}</p>
          </div>
        </div>
      )}
      <Link to="/sessions" className="button button--secondary">Open my sessions</Link>
    </section>
  );
}
