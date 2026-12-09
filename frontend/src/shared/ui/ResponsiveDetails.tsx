import { useEffect, useRef, type ReactNode } from 'react';

/** Follow breakpoint changes while letting the user toggle freely at each size. */
export function ResponsiveDetails({ className, expandAt, summary, children }: {
  className: string;
  expandAt: string;
  summary: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const media = window.matchMedia?.(`(min-width: ${expandAt})`);
    const sync = () => { if (ref.current) ref.current.open = media?.matches ?? true; };
    sync();
    media?.addEventListener('change', sync);
    return () => media?.removeEventListener('change', sync);
  }, [expandAt]);

  return <details className={className} ref={ref}><summary>{summary}</summary>{children}</details>;
}
