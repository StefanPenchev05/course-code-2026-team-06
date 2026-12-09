import { Link } from 'react-router';
import { hoursText, usePolicy } from '../../shared/policy';
import { DateMarker } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { SessionFeedback } from '../feedback';
import { ParticipantNoShow } from '../noShowReports';
import { SessionActions } from './SessionActions';
import { isWebLink, PURPOSE_LABEL, statusLabel } from './rules';
import type { Session } from './types';

interface SessionCardProps {
  session: Session;
  onChanged: (session: Session) => void;
  /** Called when the server says the session changed meanwhile (409), so the list refetches it. */
  onStale?: () => void;
  timeZone?: string;
}

/** One session as the viewer sees it: what, when, status, their role, and what they can do. */
export function SessionCard({ session, onChanged, onStale, timeZone = browserTimeZone() }: SessionCardProps) {
  const { policy } = usePolicy();
  const when = new Intl.DateTimeFormat(undefined, { timeZone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const label = `${session.subject_name} on ${when.format(new Date(session.starts_at))}`;
  const role = session.viewer_role === 'TUTOR' ? 'You are the tutor' : 'You are the student';
  const byMe = session.cancelled_by_user_id && session.cancelled_by_user_id === (session.viewer_role === 'TUTOR' ? session.tutor_id : session.student_id);

  return (
    <li className="card session agenda-item">
      <DateMarker dateTime={session.starts_at} timeZone={timeZone} />
      <div className="session__body">
        <div className="session__head">
          <h3 className="card__title">{session.subject_name}</h3>
          <span className={`badge badge--${session.status.toLowerCase()}`}>{statusLabel(session)}</span>
        </div>
        <p className="card__meta">
          {timeRange(session, timeZone)} · {session.duration_minutes} min ·{' '}
          {MODE_LABEL[session.mode]} · {PURPOSE_LABEL[session.purpose] ?? session.purpose}
        </p>
        <p className="card__meta">{role}</p>
        <p className="preserve-lines">{session.description}</p>

        {session.status === 'REQUESTED' && (
          <p className="session__deadline">{session.viewer_role === 'TUTOR' ? 'Answer by' : 'Your tutor can answer until'} <time dateTime={session.expires_at}>{when.format(new Date(session.expires_at))}</time>.</p>
        )}
        {session.status === 'ACCEPTED' && session.meeting_link && (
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
        {session.status === 'ACCEPTED' && session.meeting_room && <p>Room: {session.meeting_room}</p>}
        {session.status === 'DECLINED' && session.decline_reason && <p>Reason: {session.decline_reason}</p>}
        {session.status === 'CANCELLED' && (
          <p>
            {byMe ? 'You cancelled' : 'Cancelled'}
            {session.is_late_cancellation
              ? policy
                ? ` less than ${hoursText(policy.booking.late_cancellation_hours)} before the start`
                : ' late'
              : ''}
            {session.cancellation_reason ? `. Reason: ${session.cancellation_reason}` : '.'}
          </p>
        )}

        {session.status === 'COMPLETED' && session.viewer_role && (
          <SessionFeedback sessionId={session.id} subjectName={session.subject_name} viewerRole={session.viewer_role} />
        )}

        <SessionActions key={session.status} session={session} label={label} isTutor={session.viewer_role === 'TUTOR'} allowCancellation onChanged={onChanged} onStale={onStale}>
          <Link className="button button--secondary" to={`/report?session=${session.id}`} aria-label={`Report a problem with ${label}`}>
            Report a problem
          </Link>
        </SessionActions>
        {session.viewer_role && (session.status === 'ACCEPTED' || session.status === 'COMPLETED') && (
          <ParticipantNoShow sessionId={session.id} endsAt={session.ends_at} />
        )}
      </div>
    </li>
  );
}
