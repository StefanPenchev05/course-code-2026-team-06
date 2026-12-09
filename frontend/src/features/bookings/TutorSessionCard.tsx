import { useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { SessionActions } from './SessionActions';
import { Alert, ConfirmAction, DateMarker } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { ParticipantNoShow } from '../noShowReports';
import { sessionsApi } from './api';
import {
  bookingError,
  hasEnded,
  isWebLink,
  PURPOSE_LABEL,
  statusLabel,
} from './rules';
import type { Session } from './types';

interface TutorSessionCardProps {
  session: Session;
  /** Called with the updated session after accept, decline or completion. */
  onChanged: (session: Session) => void;
  /** Called when the server says the session changed meanwhile (409), so the list refetches it. */
  onStale?: () => void;
  timeZone?: string;
  foldNotes?: boolean;
  allowCancellation?: boolean;
  /** Injected for tests. */
  now?: Date;
}

/**
 * A session from the tutor's side. Only the next valid step is offered:
 * REQUESTED → accept or decline; ACCEPTED → complete once it has ended.
 * Other states (declined, expired, cancelled, completed, no-show) have no actions.
 */
export function TutorSessionCard({ session, onChanged, onStale, timeZone = browserTimeZone(), now, foldNotes = false, allowCancellation = false }: TutorSessionCardProps) {
  const [completeError, setCompleteError] = useState<string | null>(null);
  const when = new Intl.DateTimeFormat(undefined, { timeZone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const until = new Intl.DateTimeFormat(undefined, { timeZone, hour: '2-digit', minute: '2-digit' });
  const label = `${session.subject_name} on ${when.format(new Date(session.starts_at))}`;

  async function complete() {
    setCompleteError(null);
    try {
      onChanged(await sessionsApi.complete(session.id));
    } catch (error) {
      setCompleteError(bookingError(error));
      if (error instanceof ApiError && error.status === 409) onStale?.();
      throw error;
    }
  }

  return (
    <li className="card session teaching-session">
      <div className="agenda-item">
        <DateMarker dateTime={session.starts_at} timeZone={timeZone} />
        <div>
          <div className="session__head">
            <h3 className="card__title">{session.subject_name}</h3>
            <span className={`badge badge--${session.status.toLowerCase()}`}>{statusLabel(session)}</span>
          </div>
          <p className="card__meta">
            {timeRange(session, timeZone)} · {session.duration_minutes} min · {MODE_LABEL[session.mode]} ·{' '}
            {PURPOSE_LABEL[session.purpose] ?? session.purpose}
          </p>
        </div>
      </div>
      {session.status === 'REQUESTED' && (
        <p className="teaching-session__deadline">
          Answer by <time dateTime={session.expires_at}>{when.format(new Date(session.expires_at))}</time>, otherwise the request expires.
        </p>
      )}
      {foldNotes ? (
        <details className="session-notes">
          <summary>Student notes</summary>
          <p className="teaching-session__note">{session.description}</p>
        </details>
      ) : (
        <p className="teaching-session__note">
          <span className="muted">The student wrote:</span> {session.description}
        </p>
      )}

      <SessionActions key={session.status} session={session} label={label} isTutor allowCancellation={allowCancellation} onChanged={onChanged} onStale={onStale} />

      {session.status === 'ACCEPTED' && (
        <>
          {session.meeting_link && (
            <p>
              Meeting link:{' '}
              {isWebLink(session.meeting_link) ? (
                <a href={session.meeting_link} target="_blank" rel="noreferrer noopener">
                  {session.meeting_link}
                </a>
              ) : (
                session.meeting_link
              )}
            </p>
          )}
          {session.meeting_room && <p>Room: {session.meeting_room}</p>}
          {hasEnded(session.ends_at, now) ? (
            <ConfirmAction
              label="Mark as completed"
              ariaLabel={`Mark as completed: ${label}`}
              question="Did this session take place?"
              confirmLabel="Yes, it took place"
              onConfirm={complete}
            />
          ) : (
            <p className="muted">You can mark it as completed after it ends ({until.format(new Date(session.ends_at))}).</p>
          )}
          {completeError && <Alert>{completeError}</Alert>}
          <ParticipantNoShow sessionId={session.id} endsAt={session.ends_at} now={now} />
        </>
      )}
    </li>
  );
}
