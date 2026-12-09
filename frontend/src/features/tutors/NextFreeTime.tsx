import { useEffect, useState } from 'react';
import { usePolicy } from '../../shared/policy';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, Spinner } from '../../shared/ui';
import { browserTimeZone, MODE_LABEL, timeRange } from '../../shared/utils/datetime';
import { firstBookableTime } from '../bookings/rules';
import { tutorsApi } from './api';
import type { FreeSlot } from './types';

/**
 * Mounted only for the open preview. The full calendar and volume of requests stay on the profile.
 * Shows the first time the booking form would offer (minimum notice and shortest length, D05/D19),
 * not merely the first free interval, which may start too soon or be too short to book.
 */
export function NextFreeTime({ tutorId }: { tutorId: string }) {
  const { policy, failed: policyFailed, retry } = usePolicy();
  const [revision, setRevision] = useState(0);
  const [slots, setSlots] = useState<FreeSlot[]>();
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
        setSlots(page.data);
        setFailed(false);
      },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [tutorId, revision]);

  if (failed || policyFailed) {
    const again = () => {
      if (failed) refresh();
      if (policyFailed) retry();
    };
    return <Alert action={<Button variant="secondary" onClick={again}>Retry</Button>}>Free times could not be loaded.</Alert>;
  }
  if (slots === undefined || !policy) return <Spinner label="Checking free times…" />;
  const slot = firstBookableTime(slots, policy.booking);
  if (!slot) return <p>No free time in the next two weeks.</p>;
  const zone = browserTimeZone();
  const day = new Date(slot.starts_at).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: zone });
  return <p><time dateTime={slot.starts_at}>{day} · {timeRange(slot, zone)}</time><br/>{MODE_LABEL[slot.allowed_mode]} · {zone}</p>;
}
