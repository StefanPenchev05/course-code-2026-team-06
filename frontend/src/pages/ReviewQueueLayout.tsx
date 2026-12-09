import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate, useOutlet, useParams } from 'react-router';

import { coordinatorSections } from './coordinatorNavigation';
import { useMediaQuery } from '../shared/hooks/useMediaQuery';

/** Keep the authorized queue (including loaded pages) mounted while its record is open. */
export function ReviewQueueLayout({ children }: { children: ReactNode }) {
  const { id } = useParams();
  const detail = useOutlet();
  const { pathname, state } = useLocation();
  const applications = pathname.startsWith('/coordinator/tutor-applications');
  const navigate = useNavigate();
  const queues = coordinatorSections[0].links;
  const currentQueue = queues.find((link) => pathname === link.to || pathname.startsWith(link.to + '/'));
  const wide = useMediaQuery('(min-width: 72rem)');
  const showQueue = !id || wide;
  const queue = useRef<HTMLDivElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLAnchorElement | null>(null);
  const wasOpen = useRef(false);

  useLayoutEffect(() => {
    if (id && (state?.fromQueue || wasOpen.current)) {
      const title = review.current?.querySelector<HTMLElement>('.application-record__head h2');
      (title ?? review.current)?.focus();
    } else if (!id && wasOpen.current) {
      const row = trigger.current;
      if (row?.isConnected) row.focus();
      else queue.current?.focus();
    }
    wasOpen.current = Boolean(id);
  }, [id, state?.fromQueue]);

  return (
    <div className="review-desk">
      {applications && <header className="review-desk__heading">
        <p>Coordinator workspace</p>
        <h1>Review queue</h1>
        <div>Review applications, registrations and reports from your faculty.</div>
      </header>}
      <nav className="review-desk__tabs" aria-label="Review queues">
        {queues.map((link) => <NavLink key={link.to} to={link.to}>{link.label}</NavLink>)}
        <label className="review-desk__switch">Queue
          <select className="field__input" value={currentQueue?.to} onChange={(event) => navigate(event.target.value)}>
            {queues.map((link) => <option key={link.to} value={link.to}>{link.label}</option>)}
          </select>
        </label>
      </nav>
      <div className="review-workspace" data-reviewing={Boolean(id)}>
        {(!id || wide || state?.fromQueue) && <div hidden={!showQueue} ref={queue} tabIndex={-1} className="review-workspace__queue" onClick={(event) => {
          if (event.target instanceof Element) {
            const link = event.target.closest('a');
            if (link) trigger.current = link;
          }
        }}>
          {children}
        </div>}
        {detail && <div ref={review} role="region" aria-label="Review details" tabIndex={-1} className="review-workspace__detail">{detail}</div>}
      </div>
    </div>
  );
}
