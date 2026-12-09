import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation, useOutlet, useParams } from 'react-router';

import { useMediaQuery } from '../shared/hooks/useMediaQuery';

/** Keep the authorized queue (including loaded pages) mounted while its record is open. */
export function ReviewQueueLayout({ children }: { children: ReactNode }) {
  const { id } = useParams();
  const detail = useOutlet();
  const { state } = useLocation();
  const wide = useMediaQuery('(min-width: 72rem)');
  const showQueue = !id || wide;
  const queue = useRef<HTMLDivElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLAnchorElement | null>(null);
  const wasOpen = useRef(false);

  useLayoutEffect(() => {
    if (id) review.current?.focus();
    else if (wasOpen.current) {
      const row = trigger.current;
      if (row?.isConnected) row.focus();
      else queue.current?.focus();
    }
    wasOpen.current = Boolean(id);
  }, [id]);

  return (
    <div className="review-workspace" data-reviewing={Boolean(id)}>
      {(!id || wide || state?.fromQueue) && <div hidden={!showQueue} ref={queue} tabIndex={-1} className="review-workspace__queue" onClick={(event) => {
        if (event.target instanceof Element) {
          const link = event.target.closest('a');
          if (link) trigger.current = link;
        }
      }}>
        {children}
      </div>}
      {detail && <div ref={review} tabIndex={-1} className="review-workspace__detail">{detail}</div>}
    </div>
  );
}
