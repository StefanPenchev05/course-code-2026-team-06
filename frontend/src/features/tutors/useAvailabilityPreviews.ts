import { useEffect, useState } from 'react';
import { tutorsApi } from './api';
import type { FreeSlot, TutorMatch } from './types';

interface Preview {
  next?: FreeSlot;
  count: number;
  more: boolean;
}

const noTutors: readonly TutorMatch[] = [];

/** Load the same authorized free intervals as the profile, in small batches as results arrive. */
export function useAvailabilityPreviews(tutors: readonly TutorMatch[] = noTutors) {
  const [values, setValues] = useState<Record<string, Preview | null>>({});
  useEffect(() => {
    const controller = new AbortController();
    const from = new Date();
    const to = new Date(from);
    to.setDate(to.getDate() + 14);
    async function read() {
      for (let i = 0; i < tutors.length && !controller.signal.aborted; i += 4) {
        const batch = await Promise.all(tutors.slice(i, i + 4).map(async ({ id }) => {
          try {
            const page = await tutorsApi.availability(id, from, to, 0, controller.signal);
            return [id, { next: page.data[0], count: page.data.length, more: page.pagination.has_more }] as const;
          } catch {
            return [id, null] as const;
          }
        }));
        if (!controller.signal.aborted) setValues((previous) => ({ ...previous, ...Object.fromEntries(batch) }));
      }
    }
    void read();
    return () => controller.abort();
  }, [tutors]);
  return values;
}
