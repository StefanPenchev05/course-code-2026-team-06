import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useLiveRefresh } from '../../shared/realtime';
import { DateMarker, Icon, Spinner } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { sessionsApi } from './api';
import { statusLabel } from './rules';
import type { Session, SessionStatus } from './types';

async function nextByStatus(status: SessionStatus, now: number, signal: AbortSignal): Promise<Session | undefined> {
  let offset = 0;
  while (!signal.aborted) {
    const { data, pagination } = await sessionsApi.mine(status, offset, signal);
    const upcoming = data.find((session) => Date.parse(session.starts_at) >= now);
    if (upcoming || !pagination.has_more || data.length === 0) return upcoming;
    offset += data.length;
  }
}

export function NextSession() {
  const [load, setLoad] = useState<{ session: Session | null } | 'error' | null>(null);
  const [revision, setRevision] = useState(0);
  const timeZone = browserTimeZone();
  useLiveRefresh(['booking.changed'], () => setRevision((value) => value + 1));

  useEffect(() => {
    const controller = new AbortController();
    const now = Date.now();
    Promise.all([
      nextByStatus('ACCEPTED', now, controller.signal),
      nextByStatus('REQUESTED', now, controller.signal),
    ]).then(
      ([accepted, requested]) => {
        if (controller.signal.aborted) return;
        const next = accepted && requested
          ? (Date.parse(accepted.starts_at) <= Date.parse(requested.starts_at) ? accepted : requested)
          : (accepted ?? requested);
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
      <h2 id="home-agenda-heading"><Icon name="calendar" />Next on your schedule</h2>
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
