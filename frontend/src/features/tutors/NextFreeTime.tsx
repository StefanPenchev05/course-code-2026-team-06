import { useEffect, useState } from 'react';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, Spinner } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { tutorsApi } from './api';
import type { FreeSlot } from './types';

/** Mounted only for the open preview. The full calendar and volume of requests stay on the profile. */
export function NextFreeTime({ tutorId }: { tutorId: string }) {
  const [revision, setRevision] = useState(0);
  const [slot, setSlot] = useState<FreeSlot | null>();
  const [failed, setFailed] = useState(false);
  const refresh = () => setRevision(n => n + 1);
  useLiveRefresh(['availability.changed'], refresh, { entityId: tutorId });
  useEffect(() => {
    const controller = new AbortController();
    const from = new Date();
    const end = new Date(from.getTime() + 14 * 86400000);
    tutorsApi.availability(tutorId, from, end, 0, controller.signal).then(
      page => {
        if (controller.signal.aborted) return;
        setSlot(page.data[0] ?? null);
        setFailed(false);
      },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [tutorId, revision]);

  if (failed) return <Alert action={<Button variant="secondary" onClick={refresh}>Retry</Button>}>Free times could not be loaded.</Alert>;
  if (slot === undefined) return <Spinner label="Checking free times…" />;
  if (!slot) return <p>No free time in the next two weeks.</p>;
  const zone = browserTimeZone();
  const day = new Date(slot.starts_at).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: zone });
  return <p><time dateTime={slot.starts_at}>{day} · {timeRange(slot, zone)}</time><br/>{MODE_LABEL[slot.allowed_mode]} · {zone}</p>;
}
