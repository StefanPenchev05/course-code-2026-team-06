import { useEffect, useState } from 'react';
import { sessionsApi } from '../bookings/api';
import type { Session } from '../bookings/types';
import { useLiveRefresh } from '../../shared/realtime';

async function queue(status: 'REQUESTED' | 'ACCEPTED', signal: AbortSignal) {
  const sessions: Session[] = [];
  for (;;) {
    const page = await sessionsApi.tutorQueue(status, sessions.length, signal);
    sessions.push(...page.data);
    if (!page.pagination.has_more || !page.data.length) return sessions;
  }
}

/** An owner's published slot covers its full interval, including time already reserved. */
export function useReservations(enabled: boolean) {
  const [revision, setRevision] = useState(0);
  const [load, setLoad] = useState<{ bySlot: Map<string, Session[]> } | { error: true } | null>(null);
  const refresh = () => setRevision(n => n + 1);
  useLiveRefresh(['booking.changed'], () => { if (enabled) refresh(); });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    Promise.all([queue('REQUESTED', controller.signal), queue('ACCEPTED', controller.signal)]).then(
      pages => {
        if (controller.signal.aborted) return;
        const bySlot = new Map<string, Session[]>();
        for (const session of pages.flat().sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
          if (!session.availability_slot_id) continue;
          const rows = bySlot.get(session.availability_slot_id) ?? [];
          rows.push(session);
          bySlot.set(session.availability_slot_id, rows);
        }
        setLoad({bySlot});
      },
      () => { if (!controller.signal.aborted) setLoad({error: true}); },
    );
    return () => controller.abort();
  }, [enabled, revision]);
  return { load, refresh };
}
