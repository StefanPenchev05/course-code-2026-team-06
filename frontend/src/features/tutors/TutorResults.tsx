import { CalendarDays, ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NextFreeTime } from './NextFreeTime';
import { Avatar } from '../../shared/ui/Avatar';
import { Link, useLocation } from 'react-router';
import { MAX_WATCHED_TUTORS, useAvailabilityWatch, useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, ContentSkeleton } from '../../shared/ui';
import { PAGE_SIZE, tutorsApi } from './api';
import { searchErrorMessage } from './errors';
import { ratingText } from './format';
import type { TutorMatch, TutorSearchFilters } from './types';

type Results =
  | { key: string; status: 'ok'; items: TutorMatch[]; hasMore: boolean }
  | { key: string; status: 'error'; message: string };

/** Lists approved, active tutors for the filters; "Show more" loads the next page. */
export function TutorResults({ filters, onClear }: { filters: TutorSearchFilters; onClear: () => void }) {
  const { search } = useLocation();
  const key = JSON.stringify(filters);
  // Default to the first match only when the preview fits alongside the list.
  // An explicit choice (including closing it) survives a viewport change.
  const [preview, setPreview] = useState<string | null>();
  const [wide, setWide] = useState(() => window.matchMedia?.('(min-width: 62rem)').matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.('(min-width: 62rem)');
    const resize = () => setWide(query.matches);
    query?.addEventListener?.('change', resize);
    return () => query?.removeEventListener?.('change', resize);
  }, []);
  const [results, setResults] = useState<Results | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // Re-run only when a filter value changes, not when the parent passes a new but equal object.
    const current = JSON.parse(key) as TutorSearchFilters;
    tutorsApi.search(current, controller.signal).then(
      (page) => setResults({ key, status: 'ok', items: page.data, hasMore: page.pagination.has_more }),
      (error: unknown) => {
        if (!controller.signal.aborted) setResults({ key, status: 'error', message: searchErrorMessage(error) });
      },
    );
    return () => controller.abort();
  }, [key, attempt]);

  /**
   * Live refresh (#92): when a visible tutor's availability or rating changes, refetch the
   * same number of results in the background; the list stays on screen meanwhile.
   */
  const shown = useRef<Results | null>(null);
  useEffect(() => {
    shown.current = results;
  }, [results]);
  const refresh = useCallback(async () => {
    const before = shown.current;
    if (before?.status !== 'ok' || before.key !== key) return;
    try {
      const filtersNow = JSON.parse(key) as TutorSearchFilters;
      const items: TutorMatch[] = [];
      let hasMore = true;
      while (hasMore && items.length < Math.max(before.items.length, PAGE_SIZE)) {
        const page = await tutorsApi.search({ ...filtersNow, offset: items.length });
        items.push(...page.data);
        hasMore = page.data.length > 0 && page.pagination.has_more;
      }
      if (shown.current?.key === key) setResults({ key, status: 'ok', items, hasMore });
    } catch {
      // Keep what is shown; the next event or reconnection tries again.
    }
  }, [key]);
  const visibleTutors =
    results?.key === key && results.status === 'ok' ? results.items.slice(0, MAX_WATCHED_TUTORS).map((t) => t.id) : [];
  useAvailabilityWatch(visibleTutors, () => void refresh());
  useLiveRefresh(['availability.changed', 'activity.changed'], () => void refresh(), {
    entityId: visibleTutors,
    debounceMs: 500,
  });

  const current = results?.key === key ? results : null;
  if (!current) return <ContentSkeleton layout="results" label="Finding tutors…" />;
  if (current.status === 'error')
    return (
      <Alert
        action={
          <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        }
      >
        {current.message}
      </Alert>
    );
  if (current.items.length === 0) {
    return (
      <Alert kind="info" title="No tutors found">
        <p>There are no approved tutors matching this selection.</p>
        <Button variant="link" onClick={onClear}>
          Clear academic selection
        </Button>
      </Alert>
    );
  }

  async function showMore() {
    if (current?.status !== 'ok') return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await tutorsApi.search({ ...filters, offset: current.items.length });
      setResults({ key, status: 'ok', items: [...current.items, ...page.data], hasMore: page.pagination.has_more });
    } catch (error) {
      setMoreError(searchErrorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  }

  const selected = preview === undefined && wide ? current.items[0] : current.items.find((item) => item.id === preview);
  const panel = selected && (
    <aside id="time-preview" className="time-preview panel" aria-label={'Availability for ' + selected.name}>
      <h3>
        <CalendarDays size={20} aria-hidden /> Next free time
      </h3>
      <strong>{selected.name}</strong>
      <NextFreeTime key={selected.id} tutorId={selected.id} />
      <Link to={`/tutors/${selected.id}${search}#free-times-heading`}>
        View full schedule <ArrowRight size={16} aria-hidden />
      </Link>
    </aside>
  );
  return (
    <section className="tutor-results" aria-labelledby="results-heading">
      <h2 id="results-heading">
        {current.items.length} {current.items.length === 1 ? 'tutor' : 'tutors'}
        {current.hasMore ? ' so far' : ''}
      </h2>
      <div className={selected && wide ? 'comparison with-preview' : 'comparison'}>
        <ul className="matches">
          {current.items.map((tutor) => {
            const active = selected?.id === tutor.id;
            return (
              <li key={tutor.id}>
                <div className="match panel" data-selected={active}>
                  <Avatar name={tutor.name} />
                  <div className="identity">
                    <h3 className="card__title">
                      <Link to={`/tutors/${tutor.id}${search}`}>{tutor.name}</Link>
                    </h3>
                    <p className="result-rating" aria-label="Student rating">
                      {ratingText(tutor)}
                    </p>
                  </div>
                  <p className="result-description">{tutor.offering.description || tutor.description}</p>
                  <div className="result-actions">
                    <Link
                      className="button button--primary"
                      to={`/tutors/${tutor.id}${search}`}
                      aria-label={'View profile for ' + tutor.name}
                    >
                      View profile <ArrowRight size={16} aria-hidden />
                    </Link>
                    <Button
                      variant="outline"
                      size="small"
                      className="preview-time"
                      aria-expanded={active}
                      aria-controls={active ? 'time-preview' : undefined}
                      onClick={() => setPreview(active ? null : tutor.id)}
                    >
                      {active ? 'Hide free time' : 'Preview next free time'}
                    </Button>
                  </div>
                </div>
                {!wide && active && panel}
              </li>
            );
          })}
        </ul>
        {wide && panel}
      </div>
      {moreError && <Alert>{moreError}</Alert>}
      {current.hasMore && (
        <Button variant="secondary" onClick={() => void showMore()} loading={loadingMore}>
          Show more tutors
        </Button>
      )}
    </section>
  );
}
