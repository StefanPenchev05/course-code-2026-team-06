import { Heading } from '../shared/components/Workspace';
import { useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { OneOffForm } from '../features/availability/OneOffForm';
import { UpcomingWindows } from '../features/availability/UpcomingWindows';
import { WeeklyRules } from '../features/availability/WeeklyRules';
import { useLiveRefresh } from '../shared/realtime';

/** A tutor manages when students can book them (#31). */
export function TutorAvailabilityPage() {
  // Any change (add, remove, edit, restore) reloads every list on the page.
  const [reloadKey, setReloadKey] = useState(0);
  const changed = () => setReloadKey((n) => n + 1);
  // Live (#92): bookings, cancellations and changes from another tab reach this page as
  // availability.changed for the tutor's own ID. A separate counter, so that the echo of the
  // tutor's own change doesn't hide the confirmation they just got.
  const { user } = useAuth();
  const [liveKey, setLiveKey] = useState(0);
  useLiveRefresh(['availability.changed'], () => setLiveKey((n) => n + 1), { entityId: user?.id });

  return (
    <section className="page">
      <Heading
        category="Teaching"
        title="My availability"
        action={
          <div className="button-row">
            <a className="button button--secondary" href="#weekly-heading">
              Weekly times
            </a>
            <a className="button button--primary" href="#one-off-heading">
              Add time
            </a>
          </div>
        }
      >
        Your free times apply to all your approved subjects.
      </Heading>
      <UpcomingWindows reloadKey={reloadKey} liveKey={liveKey} onChanged={changed} />
      <div className="split planners">
        <OneOffForm onAdded={changed} />
        <WeeklyRules reloadKey={reloadKey} liveKey={liveKey} onChanged={changed} />
      </div>
    </section>
  );
}
