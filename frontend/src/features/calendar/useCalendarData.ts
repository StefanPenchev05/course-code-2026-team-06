import { useEffect, useState } from 'react';
import { noLongerVisible } from '../../shared/api/errors';
import type { Page } from '../../shared/api/client';
import type { DateRange } from './dates';

interface Load<T> {
  key: string;
  data?: T;
  error?: unknown;
}

export async function collectCalendarPages<T>(load: (offset: number) => Promise<Page<T>>): Promise<T[]> {
  const results: T[] = [];
  for (;;) {
    const { data, pagination } = await load(results.length);
    results.push(...data);
    if (!pagination.has_more) return results;
    if (data.length === 0 || results.length > 100_000) throw new Error('The calendar could not read all events for this range.');
  }
}

export function useCalendarData<T>(range: DateRange, source: string, load: (range: DateRange, signal: AbortSignal) => Promise<T>, externalRevision = 0) {
  const from = range.from.toISOString();
  const to = range.to.toISOString();
  const key = `${source}:${from}:${to}`;
  const [state, setState] = useState<Load<T>>();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load({ from: new Date(from), to: new Date(to) }, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ key, data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState((previous) => ({
            key, error,
            data: previous?.key === key && !noLongerVisible(error) ? previous.data : undefined,
          }));
        }
      },
    );
    return () => controller.abort();
  }, [from, to, key, revision, externalRevision, load]);

  return {
    data: state?.key === key ? state.data : undefined,
    error: state?.key === key ? state.error : undefined,
    refresh: () => setRevision((value) => value + 1),
  };
}
