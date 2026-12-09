import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../shared/api/errors';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, DateMarker, Spinner } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { useAuth } from '../auth/AuthContext';
import { feedbackApi } from './api';
import { AverageRating, RatingStars } from './Rating';
import type { FeedbackEntry, TutorActivity, UpcomingSession } from './types';

type Load =
  | { attempt: number; status: 'ready'; activity: TutorActivity; feedback: FeedbackEntry[]; hasMoreFeedback: boolean }
  | { attempt: number; status: 'error'; message: string };

const isWebLink = (value: string) => /^https?:\/\//i.test(value);

/** A tutor's totals, next accepted sessions and the feedback students gave (FR14, UC10). */
export function ActivityOverview({ timeZone = browserTimeZone() }: { timeZone?: string }) {
  const { user } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const upcomingHeading = useId();
  const feedbackHeading = useId();
  const totalsHeading = useId();

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([feedbackApi.activity(controller.signal), feedbackApi.received(0, controller.signal)]).then(
      ([activity, feedback]) =>
        setLoad({ attempt, status: 'ready', activity, feedback: feedback.data, hasMoreFeedback: feedback.pagination.has_more }),
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({ attempt, status: 'error', message: errorMessage(error) });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  /**
   * Live refresh (#93): new feedback, completions and corrected no-show decisions
   * (activity.changed) and accepted or cancelled sessions (booking.changed) update the
   * totals in place. As much feedback as is shown is loaded again, so "Show more" results
   * stay. A failure keeps what is shown; the next event or reconnection retries.
   */
  const refresh = () => {
    const before = load;
    if (before?.status !== 'ready') return;
    void (async () => {
      try {
        const activity = await feedbackApi.activity();
        const feedback: FeedbackEntry[] = [];
        let hasMoreFeedback = true;
        while (hasMoreFeedback && (feedback.length === 0 || feedback.length < before.feedback.length)) {
          const page = await feedbackApi.received(feedback.length);
          feedback.push(...page.data);
          hasMoreFeedback = page.pagination.has_more;
          if (page.data.length === 0) break;
        }
        setLoad((previous) =>
          previous?.status === 'ready' && previous.attempt === before.attempt ? { ...previous, activity, feedback, hasMoreFeedback } : previous,
        );
      } catch {
        // Keep what is shown.
      }
    })();
  };
  useLiveRefresh(['activity.changed'], refresh, { entityId: user?.id });
  useLiveRefresh(['booking.changed'], refresh);

  const current = load?.attempt === attempt ? load : null;
  if (!current) return <Spinner label="Loading your activity…" />;
  if (current.status === 'error') {
    return (
      <Alert
        title="Your activity could not be loaded"
        action={
          <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        }
      >
        {current.message}
      </Alert>
    );
  }

  const { activity, feedback } = current;
  const upcoming = activity.upcoming_sessions;
  const hours = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const day = new Intl.DateTimeFormat(undefined, { timeZone, day: 'numeric', month: 'long', year: 'numeric' });

  async function showMoreFeedback() {
    if (current?.status !== 'ready') return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await feedbackApi.received(current.feedback.length);
      // New feedback shifts the pages (newest first), so skip entries already shown.
      const shown = new Set(current.feedback.map((entry) => entry.session_id));
      setLoad({
        ...current,
        feedback: [...current.feedback, ...page.data.filter((entry) => !shown.has(entry.session_id))],
        hasMoreFeedback: page.pagination.has_more,
      });
    } catch (error) {
      setMoreError(errorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <section className="teaching-panel teaching-totals" aria-labelledby={totalsHeading}>
        <h2 id={totalsHeading}>Teaching totals</h2>
        <dl className="stats">
          <div className="stats__item">
            <dt>Completed sessions</dt>
            <dd>{activity.completed_sessions}</dd>
          </div>
          <div className="stats__item">
            <dt>Hours taught</dt>
            <dd>{hours.format(activity.hours_taught)}</dd>
          </div>
          <div className="stats__item">
            <dt>Average rating</dt>
            {activity.average_rating === null ? (
              <dd className="stats__empty">No ratings yet</dd>
            ) : (
              <dd>
                <AverageRating average={activity.average_rating} />
              </dd>
            )}
          </div>
          <div className="stats__item">
            <dt>Ratings received</dt>
            <dd>{activity.rating_count}</dd>
          </div>
        </dl>
        <p className="teaching-panel__hint">Only sessions marked as completed count. Sessions confirmed as no-shows are left out.</p>
      </section>

      <div className="teaching-grid teaching-grid--activity">
        <section className="teaching-panel" aria-labelledby={upcomingHeading}>
          <h2 id={upcomingHeading}>Upcoming sessions</h2>
          {upcoming.length === 0 ? (
            <p className="teaching-empty">
              No confirmed sessions are coming up. Students can book you during your <Link to="/tutor/availability">free times</Link>.
            </p>
          ) : (
            <ul className="card-list teaching-activity-list">
              {upcoming.map((session) => (
                <UpcomingCard key={session.id} session={session} timeZone={timeZone} />
              ))}
            </ul>
          )}
          {activity.pagination.has_more && (
            <p className="muted">
              Only the next {upcoming.length} are shown. All confirmed sessions are on the <Link to="/tutor">Teaching</Link> page.
            </p>
          )}
        </section>

        <section className="teaching-panel" aria-labelledby={feedbackHeading}>
          <h2 id={feedbackHeading}>Feedback from students</h2>
          {feedback.length === 0 ? (
            <p className="teaching-empty">No feedback yet. Students can rate a session once you have marked it as completed.</p>
          ) : (
            <ul className="card-list teaching-activity-list">
              {feedback.map((entry) => (
                <li key={entry.session_id} className="card">
                  <div className="session__head">
                    <h3 className="card__title">{entry.subject_name}</h3>
                    <RatingStars rating={entry.rating} />
                  </div>
                  <p className="card__meta">Session on <time dateTime={entry.starts_at}>{day.format(new Date(entry.starts_at))}</time></p>
                  {entry.comment ? <p className="preserve-lines feedback__comment">{entry.comment}</p> : <p className="muted">No comment.</p>}
                </li>
              ))}
            </ul>
          )}
          {moreError && <Alert>{moreError}</Alert>}
          {current.hasMoreFeedback && (
            <Button variant="secondary" onClick={() => void showMoreFeedback()} loading={loadingMore}>
              Show more feedback
            </Button>
          )}
        </section>
      </div>
    </>
  );
}

function UpcomingCard({ session, timeZone }: { session: UpcomingSession; timeZone: string }) {
  return (
    <li className="card agenda-item">
      <DateMarker dateTime={session.starts_at} timeZone={timeZone} />
      <div>
        <h3 className="card__title">{session.subject_name}</h3>
        <p className="card__meta">{timeRange(session, timeZone)} · {MODE_LABEL[session.mode]}</p>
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
      </div>
    </li>
  );
}
